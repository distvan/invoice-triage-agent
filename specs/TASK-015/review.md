VERDICT: PASS

# Review of TASK-015: Business run summary

## Acceptance criteria
- [x] @AC1 Summary of a typical run with the default minutes per invoice: `RunSummary.format` puts the eight parts in the spec's order and joins them with `" | "`. The test "@AC1 summary of a typical run…" uses the `typical` report (processed 12, durationMs 18400, byRoute 7/3/2, injectionFlagged 1, skipped 0, failed 0) and asserts `assert.equal(new RunSummary().format(typical), "Processed 12 invoices in 18.4 seconds | 7 auto-routed | 3 pending approval | 2 manual review | 1 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~28 min (4 min per auto-routed invoice)")`. The rules give 18400/1000 = 18.4 and 7×4 = 28.
- [x] @AC2 Configured minutes per invoice change the estimate: the constructor stores `minutesPerInvoice`, and `format` uses it both for the saved minutes and for the stated assumption. The test "@AC2…" asserts `assert.equal(line.endsWith("Estimated manual time saved: ~42 min (6 min per auto-routed invoice)"), true)` with `new RunSummary(6).format(typical)`. The rules give 7×6 = 42.
- [x] @AC3 A single invoice is written in the singular and the duration has one decimal: the noun is `invoice` when `processed === 1`. Seconds are rounded on the tenths scale first (`Math.round(durationMs / 100) / 10`, then `toFixed(1)`), so 950 gives `1.0`. A plain `(0.95).toFixed(1)` would give `"0.9"`, so this test really checks the rounding. The test "@AC3…" asserts `assert.equal(line.startsWith("Processed 1 invoice in 1.0 seconds"), true)` with `report({ processed: 1, durationMs: 950 })`.
- [x] @AC4 An empty run: every count is printed as it is, and 0/1000 gives `0.0`. With 0 the noun is plural, and the saved time is 0×4 = 0. The test "@AC4 an empty run" asserts `assert.equal(new RunSummary().format(report({})), "Processed 0 invoices in 0.0 seconds | 0 auto-routed | 0 pending approval | 0 manual review | 0 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~0 min (4 min per auto-routed invoice)")`.
- [x] Task: the constructor default is `4`. `constructor(minutesPerInvoice = 4)` sets it, and the AC1 and AC4 tests check it through the `(4 min per auto-routed invoice)` text.
- [x] Task: `RunReport` comes from `src/triage-pipeline.ts`. It is imported with `import type { RunReport } from "./triage-pipeline.ts"`, and the fields used (`processed`, `durationMs`, `byRoute`, `injectionFlagged`, `skipped`, `failed`) all exist on that type.

## Constitution and stack rules
- [x] There is one exported class, `RunSummary`, in `src/run-summary.ts`. It is a named export, not a default export.
- [x] The class, the constructor and `format` each have a `/** */` comment.
- [x] The code uses only erasable syntax: a private `#field` that the constructor assigns, and no parameter property. There is no `any` and no non-null assertion.
- [x] The tests use `node:test` and `node:assert/strict`, and the relative imports end in `.ts`.
- [x] Deviation from the plan: the plan said `toFixed(1)` alone. The code rounds to tenths first, and a comment explains why. The deviation is justified: `toFixed(1)` alone could not produce the spec's `950` → `1.0`.

## Decisions
- [x] `decisions.md` lists no decisions ("None."), so there is nothing to check. No earlier decision covers this behaviour.
