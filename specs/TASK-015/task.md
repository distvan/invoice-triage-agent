# TASK-015: Business run summary

## Description
Delivery managers want numbers. At the end of a run the harness prints a one-line business summary: how many invoices
were processed, how fast, where they went, how many prompt injections were flagged, and an estimate of the manual work
saved. The estimate is deliberately conservative and its assumption is printed: only invoices filed automatically
count, at a configurable number of minutes each.

A `RunSummary` class in `src/run-summary.ts`:

- `constructor(minutesPerInvoice?: number)` – default `4`.
- `format(report: RunReport): string` – `RunReport` from `src/triage-pipeline.ts`. One line, the parts joined with
  `" | "`, in this order:
  1. `"Processed <processed> invoices in <seconds> seconds"` – `durationMs / 1000` with one decimal (`18.4`);
     `"invoice"` when exactly 1;
  2. `"<n> auto-routed"`;
  3. `"<n> pending approval"`;
  4. `"<n> manual review"`;
  5. `"<n> prompt injection flagged"`;
  6. `"<skipped> skipped"`;
  7. `"<failed> failed"`;
  8. `"Estimated manual time saved: ~<auto × minutes> min (<minutes> min per auto-routed invoice)"`.

## Scope
The report comes from `TriagePipeline.run()`. Localisation, colours and multi-line output are out of scope. Behaviour
these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. A report with `processed` 12, `durationMs` 18400, `byRoute` `{ auto: 7, pending_approval: 3, manual_review: 2 }`, `injectionFlagged` 1, `skipped` 0, `failed` 0 gives `"Processed 12 invoices in 18.4 seconds | 7 auto-routed | 3 pending approval | 2 manual review | 1 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~28 min (4 min per auto-routed invoice)"`.
2. With `new RunSummary(6)` the same report ends with `"Estimated manual time saved: ~42 min (6 min per auto-routed invoice)"`.
3. A report with `processed` 1 and `durationMs` 950 starts with `"Processed 1 invoice in 1.0 seconds"`.
4. An empty report (all counts 0, `durationMs` 0) gives `"Processed 0 invoices in 0.0 seconds | 0 auto-routed | 0 pending approval | 0 manual review | 0 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~0 min (4 min per auto-routed invoice)"`.
