# Plan: TASK-003 Decision validator

## Files
- Create `src/decision-validator.ts`: `export type InvoiceDecision`, `export type ValidationResult`,
  `export class DecisionValidator` (named exports, no default export).
- Create `tests/decision-validator.test.ts`: `node:test` unit tests.
- Nothing else changes: `src/category-policy.ts` and `src/vendor-registry.ts` are only imported; config files are
  protected.

## Design (`src/decision-validator.ts`)

Imports (both classes are used only as types here, so type-only imports):
```ts
import type { CategoryPolicy } from "./category-policy.ts";
import type { VendorRegistry } from "./vendor-registry.ts";
```

Exported types exactly as the task states them:
```ts
export type InvoiceDecision = {
  vendor: string; date: string; amount: number; currency: string;
  invoiceNumber: string; category: string; summary: string; reasoning: string;
};
export type ValidationResult = { ok: true; decision: InvoiceDecision } | { ok: false; errors: string[] };
```

Module-level constants and helpers (not exported):
```ts
const FIELDS = ["vendor", "date", "amount", "currency", "invoiceNumber", "category", "summary", "reasoning"] as const;
const FIELD_SET: ReadonlySet<string> = new Set(FIELDS);
const CURRENCIES: readonly string[] = ["EUR", "USD", "HUF"];
const INVOICE_NUMBER = /^[A-Za-z0-9][A-Za-z0-9/-]{2,39}$/;
const DATE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;   // \d without the u flag is ASCII 0-9 only
const MIN_DATE = "2000-01-01";

function isPlainObject(value: unknown): value is Record<string, unknown>
  // typeof value === "object" && value !== null && (proto === Object.prototype || proto === null)  (D1; arrays fail)
function isValidDate(value: unknown): value is string
  // string, matches DATE_FORMAT, month 1..12, day 1..daysInMonth(year, month) with Gregorian leap years,
  // and value >= MIN_DATE (string comparison is correct for this fixed format)  (D7)
function hasAtMostTwoDecimals(value: number): boolean
  // const s = String(value); no "e" in s; digits after "." (if any) <= 2  (D8)
function trimmedText(value: unknown, max: number): string | undefined
  // typeof string, t = value.trim(), 1 <= t.length <= max → t, else undefined  (D6)
function describe(value: unknown): string
  // string → verbatim; else try { const json = JSON.stringify(value); if (typeof json === "string") return json; }
  // catch { /* fall through */ } return typeof value;  (D10; must never throw)
```
(Avoid an empty `catch {}` block; return `typeof value` from inside the catch instead.)

```ts
/** Strictly validates an LLM's invoice decision against the schema, the allowed categories and the vendor master data. */
export class DecisionValidator {
  readonly #categories: CategoryPolicy;
  readonly #vendors: VendorRegistry;
  readonly #today: string;

  /** Creates a validator; `today` is a YYYY-MM-DD date, throws an Error "today must be a valid YYYY-MM-DD date" otherwise. */
  constructor(categories: CategoryPolicy, vendors: VendorRegistry, today: string)

  /** Validates an untrusted decision; returns the cleaned decision, or every rule violation in rule order. Never throws. */
  validate(input: unknown): ValidationResult
}
```
Fields declared and assigned in the constructor (no parameter properties). Constructor: `if (!isValidDate(today)) throw new Error("today must be a valid YYYY-MM-DD date")` (D14).

`validate` algorithm (errors: `string[] = []`):
1. `if (!isPlainObject(input)) return { ok: false, errors: ["decision must be an object"] }`.
2. `present(name) = Object.hasOwn(input, name)` (D2). For each name in `FIELDS` not present: push
   `` `missing field: ${name}` ``. Then for each key of `Object.keys(input)` not in `FIELD_SET`: push
   `` `unknown field: ${key}` `` (D3, D5).
3. Each value rule runs only if its field is present (D4) and yields a narrowed local or `undefined`:
   - `vendor = trimmedText(input.vendor, 100)`; undefined → vendor message.
   - `date`: `isValidDate(v)` else date-invalid message; if valid and `v > this.#today` → future message (and treat
     as failed).
   - `amount`: `typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1000000 && hasAtMostTwoDecimals(v)` else
     amount message.
   - `currency`: `typeof v === "string" && CURRENCIES.includes(v)` else currency message.
   - `invoiceNumber`: `typeof v === "string" && INVOICE_NUMBER.test(v)` else format message.
   - `category`: `typeof v === "string" && this.#categories.isAllowed(v)` else
     `` `category is not allowed: ${describe(v)}` ``.
   - `summary = trimmedText(v, 200)`, then `reasoning = trimmedText(v, 500)`, each with its message.
4. Rule 10 (D11): if `vendor` and `category` locals are defined: `entry = this.#vendors.find(vendor)`; if `entry`
   and `category !== entry.category` and `category !== this.#categories.fallback()` → push
   `` `category ${category} does not match vendor ${entry.name} (expected ${entry.category})` ``.
5. If `errors.length > 0` or any local is `undefined` → `{ ok: false, errors }`. Otherwise return
   `{ ok: true, decision: { vendor: entry?.name ?? vendor, date, amount, currency, invoiceNumber, category, summary, reasoning } }`
   (fields in type order; trimmed texts; new object, D13). The input is only read, never written.
- Read values as `input[name]` (type `unknown`); no `any`, no `!`, no `as` needed beyond narrowing.
- Split the work into private methods (`#checkFields`, `#checkValues`, ...) if a single method grows long; behaviour
  is what counts.

## Testing approach (`tests/decision-validator.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import { CategoryPolicy } from "../src/category-policy.ts"`, `import { VendorRegistry } from "../src/vendor-registry.ts"`,
`import { DecisionValidator } from "../src/decision-validator.ts"`.
Helpers: `const TODAY = "2026-12-06"`; `const validator = new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), TODAY)`;
`function validDecision(): Record<string, unknown>` returning a fresh copy of the AC1 decision;
`function withField(name, value)` = `{ ...validDecision(), [name]: value }`.
Failures are checked with `assert.deepEqual(result, { ok: false, errors: [...] })` (exact lists); successes with
`assert.equal(result.ok, true)` then narrowing `if (!result.ok) assert.fail(...)`.
Every quoted value of `acceptance.feature` appears literally in the tests.

| Scenario | Test |
|---|---|
| @AC1 | valid AC1 decision → `ok: true`, `decision.vendor` `"Nimbus Cloud Ltd."`; also deepEqual the whole decision (other fields unchanged). |
| @AC2 | `validate(null)` and `validate([])` each deepEqual `{ ok: false, errors: ["decision must be an object"] }`; extra: `"text"`, `42`, `undefined`, `new Date()` same (D1); `Object.create(null)` gets missing-field errors instead. |
| @AC3 | decision without `amount` plus `deleteFiles: true` → errors exactly `["missing field: amount", "unknown field: deleteFiles"]`. |
| @AC4 | `category: "Marketing"` → `["category is not allowed: Marketing"]`. |
| @AC5 | `date: "2026-02-30"` → `["date must be a valid YYYY-MM-DD date"]`; `date: "2026-12-07"` → `["date must not be in the future"]`. |
| @AC6 | `amount` `0.001`, `-5`, `"145.50"` each → `["amount must be a positive number below 1000000 with at most 2 decimals"]`; extra: `NaN`, `Infinity`, `0.30000000000000004`, `-0` (D8). |
| @AC7 | `currency: "GBP"` → currency message; `invoiceNumber: "../../etc"` → `["invoiceNumber has an invalid format"]`. |
| @AC8 | vendor `"Nimbus Cloud Ltd."`, category `"Office_and_Hardware"` → `["category Office_and_Hardware does not match vendor Nimbus Cloud Ltd. (expected Cloud_Infrastructure)"]`. |
| @AC9 | vendor `"Unknown Corp"`, category `"SaaS_Subscriptions"` → ok, `decision.vendor` `"Unknown Corp"`. |
| @AC10 | `currency: "GBP"` + `category: "Marketing"` → exactly `["currency must be one of EUR, USD, HUF", "category is not allowed: Marketing"]`. |
| @AC11 | input with vendor `"  nimbus cloud  "`; `const before = structuredClone(input)`; validate → ok; `assert.deepEqual(input, before)`; `assert.notEqual(result.decision, input)`. |
| @AC12 | vendor `"Nimbus Cloud Ltd."`, category `"Needs_Manual_Review"` → ok. |
| @AC13 | ok for date `"2000-01-01"`, `"2026-12-06"`, `"2024-02-29"`; amount `145.50`, `999999.99`, `0.01`. |
| @AC14 | date `"1999-12-31"`, `"2100-02-29"` → date-invalid; amount `1000000` → amount; currency `"eur"` → currency; invoiceNumber `"AB"` → format message. |
| @AC15 | vendor `"   "` and `"a".repeat(101)` → vendor message; summary `"a".repeat(201)` → summary message; reasoning `""` → reasoning message. Extra: vendor `"a".repeat(100)` and reasoning of 500 chars are valid. |
| @AC16 | vendor `"  Unknown Corp  "`, summary `"  Monthly compute usage  "` → ok, `decision.vendor` `"Unknown Corp"`, `decision.summary` `"Monthly compute usage"`. |
| @AC17 | `validate({})` → exactly the eight `missing field: …` messages, from `"missing field: vendor"` to `"missing field: reasoning"`, in type order. |
| @AC18 | `category: 42` → `["category is not allowed: 42"]`; extra: `category: null` → `"category is not allowed: null"`. |
| @AC19 | `assert.throws(() => new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), "2026-13-01"), { message: "today must be a valid YYYY-MM-DD date" })`. |

Optional extras: a present-but-`undefined` field gives its value error, not a missing one (D2); unknown field with
an otherwise valid decision fails (D5); non-string vendor gives the vendor error and no mismatch error (D11).

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci` must all pass.
