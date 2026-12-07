# Plan for TASK-015

## Files
- Create `src/run-summary.ts`: exports class `RunSummary` (named export, no default export).
- Create `tests/run-summary.test.ts`: `node:test` tests.
- No other file changes. `src/triage-pipeline.ts` is not touched; `RunReport` is imported from it as a type.

## `src/run-summary.ts`
```ts
import type { RunReport } from "./triage-pipeline.ts";

/** Formats a triage run report as a one-line business summary. */
export class RunSummary {
  readonly #minutesPerInvoice: number;

  /** Creates the formatter; `minutesPerInvoice` (default 4) is the manual time each auto-routed invoice saves. */
  constructor(minutesPerInvoice = 4) { this.#minutesPerInvoice = minutesPerInvoice; }

  /** Returns the summary line of the report: eight parts joined with " | ". */
  format(report: RunReport): string { ... }
}
```
- No constructor parameter property (erasable syntax only): declare the field and assign it.
- Seconds: `(report.durationMs / 1000).toFixed(1)`.
- Noun: `report.processed === 1 ? "invoice" : "invoices"`.
- Saved minutes: `report.byRoute.auto * this.#minutesPerInvoice`, written with template literals (`${n}`).
- Build the eight parts in an array in the order of `spec.md` and `join(" | ")`.
- `byRoute` is `Record<ReviewRoute, number>`, so its keys are typed values (no `undefined` narrowing needed).
- `/** */` comments on the class, constructor and `format`.

## Testing approach (`tests/run-summary.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import { RunSummary } from "../src/run-summary.ts"`, `import type { RunReport } from "../src/triage-pipeline.ts"`.
A local helper `report(overrides: Partial<RunReport>): RunReport` builds a report with `items: []` and all counts 0
(`byRoute: { auto: 0, pending_approval: 0, manual_review: 0 }`), then applies the overrides.

| Scenario | Test |
|---|---|
| `@AC1` | `new RunSummary().format(...)` of processed 12, durationMs 18400, byRoute 7/3/2, injectionFlagged 1, skipped 0, failed 0 `assert.equal`s the full AC1 string. |
| `@AC2` | `new RunSummary(6).format(<AC1 report>)` `.endsWith("Estimated manual time saved: ~42 min (6 min per auto-routed invoice)")` is `true` (`assert.equal(..., true)` or `assert.ok`). |
| `@AC3` | `new RunSummary().format(report({ processed: 1, durationMs: 950 }))` `.startsWith("Processed 1 invoice in 1.0 seconds")` is `true`. |
| `@AC4` | `new RunSummary().format(report({}))` `assert.equal`s the full AC4 string. |

The QA gate runs `node --test`, `tsc` and `biome ci`; all must pass.
