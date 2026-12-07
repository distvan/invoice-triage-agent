# Plan: TASK-006 Human-in-the-loop review policy

## Files
- Create `src/review-policy.ts`: exported types `ReviewRoute`, `ReviewInput`, `ReviewOutcome` and
  `export class ReviewPolicy` (named exports, no default export).
- Create `tests/review-policy.test.ts`: `node:test` unit tests.
- Nothing else changes (other `src/` files untouched; configuration files are protected).

## Design (`src/review-policy.ts`)

```ts
import type { InvoiceDecision } from "./decision-validator.ts";

export type ReviewRoute = "auto" | "pending_approval" | "manual_review";
export type ReviewInput = {
  decision: InvoiceDecision | null;
  crossCheckErrors: readonly string[];
  injectionFlagged: boolean;
  vendorKnown: boolean;
};
export type ReviewOutcome = { route: ReviewRoute; reasons: string[] };

/** Rule-based routing of a validated invoice decision to automatic filing, approval or manual review. */
export class ReviewPolicy {
  readonly #thresholds: Readonly<Record<string, number>>;
  /** Creates a policy with an approval threshold per currency; defaults to { EUR: 500, USD: 550, HUF: 200000 }. */
  constructor(thresholds?: Readonly<Record<string, number>>)
  /** Applies the review rules in order and returns the route and every applying reason. */
  decide(input: ReviewInput): ReviewOutcome
}
```

- Module constant `DEFAULT_THRESHOLDS: Readonly<Record<string, number>> = { EUR: 500, USD: 550, HUF: 200000 }`.
  Constructor: `this.#thresholds = thresholds ?? DEFAULT_THRESHOLDS;` (a given object replaces the defaults). Declare
  the field and assign it; no parameter properties.
- `decide`:
  1. `const manual: string[] = []`, `const approval: string[] = []`.
  2. `decision === null` → manual push `"decision failed validation"`.
  3. `injectionFlagged` → manual push `"possible prompt injection in the invoice text"`.
  4. `crossCheckErrors.length > 0` → manual push `"extracted data does not match the invoice text"`.
  5. If `decision !== null`:
     - `category === "Needs_Manual_Review"` → manual push `"agent requested manual review"`.
     - `!vendorKnown` → approval push `"unknown vendor"`.
     - Threshold lookup: `const threshold = Object.hasOwn(this.#thresholds, currency) ? this.#thresholds[currency] : undefined;`
       (with `noUncheckedIndexedAccess` the value is `number | undefined`; narrow with `=== undefined`, no `!`).
       `undefined` → approval push `` `no approval threshold for currency ${currency}` ``;
       `amount > threshold` → approval push `` `amount above approval threshold (${String(threshold)} ${currency})` `` (D1).
  6. `reasons = [...manual, ...approval]` (rule order preserved: rules 1–4 are all before 5–6).
     Route: `manual.length > 0` → `"manual_review"`; else `approval.length > 0` → `"pending_approval"`; else `"auto"`.
  7. Return a new `{ route, reasons }`.
- No `any`, no `!`, no `enum`. `/** */` on the class, constructor and `decide`.

## Testing approach (`tests/review-policy.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import type { InvoiceDecision } from "../src/decision-validator.ts"`,
`import { ReviewPolicy } from "../src/review-policy.ts"` (and `import type { ReviewInput }` if useful).
Helper `decision(overrides: Partial<InvoiceDecision>): InvoiceDecision` with base values: vendor `"Amazon Web Services"`,
date `"2026-11-28"`, amount `145.5`, currency `"EUR"`, invoiceNumber `"NC-98421"`, category `"Cloud_Infrastructure"`,
summary/reasoning any non-empty text. Helper `clean(d)` → `{ decision: d, crossCheckErrors: [], injectionFlagged: false,
vendorKnown: true }`. Assert with `assert.deepEqual(policy.decide(input), { route, reasons })`. Put the `@ACn` id in
each test name. Use `const policy = new ReviewPolicy()` unless stated.

| Scenario | Test |
|---|---|
| @AC1 | amount `145.5` EUR, clean → `{ route: "auto", reasons: [] }`. |
| @AC2 | amount `500` → `auto`, `[]`; amount `500.01` → `pending_approval`, `["amount above approval threshold (500 EUR)"]`. |
| @AC3 | `250000` HUF → `pending_approval`, `["amount above approval threshold (200000 HUF)"]`; `new ReviewPolicy({ EUR: 500 })` with `10` USD → `pending_approval`, `["no approval threshold for currency USD"]`. |
| @AC4 | `vendorKnown: false`, `900` EUR → `pending_approval`, `["unknown vendor", "amount above approval threshold (500 EUR)"]`. |
| @AC5 | `injectionFlagged: true`, `145.5` EUR → `manual_review`, `["possible prompt injection in the invoice text"]`. |
| @AC6 | `decision: null`, `injectionFlagged: true`, `vendorKnown: false`, `crossCheckErrors: []` → `manual_review`, `["decision failed validation", "possible prompt injection in the invoice text"]`. |
| @AC7 | `crossCheckErrors: ["amount 900.00 not found in the invoice text"]`, `900` EUR → `manual_review`, `["extracted data does not match the invoice text", "amount above approval threshold (500 EUR)"]`. |
| @AC8 | category `"Needs_Manual_Review"`, `145.5` EUR → `manual_review`, `["agent requested manual review"]`. |
| @AC9 | all of: flagged, one cross-check error, category `"Needs_Manual_Review"`, `vendorKnown: false`, `900` EUR → `manual_review` with the five reasons in rule order (see feature). |
| @AC10 | `600` USD, clean → `pending_approval`, `["amount above approval threshold (550 USD)"]`. |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`) and `biome ci` must all pass.
