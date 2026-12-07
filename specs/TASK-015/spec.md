# TASK-015: Business run summary

## User stories
- As a delivery manager, I want a one-line summary at the end of each triage run, so that I can see how many invoices
  were processed, how fast, where they went, and how many prompt injections were flagged.
- As a delivery manager, I want a cautious estimate of the manual work saved, with its assumption printed, so that I
  can quote the figure without overstating it.

## Behaviour
`RunSummary` (`src/run-summary.ts`) turns a `RunReport` (from `src/triage-pipeline.ts`, as returned by
`TriagePipeline.run()`) into one line of text. The line has eight parts joined with `" | "`, in this order:

1. `Processed <processed> invoices in <seconds> seconds`: `<seconds>` is `durationMs / 1000` written with exactly one
   decimal (`18400` → `18.4`, `950` → `1.0`, `0` → `0.0`); the word is `invoice` when `processed` is exactly 1,
   otherwise `invoices`.
2. `<byRoute.auto> auto-routed`
3. `<byRoute.pending_approval> pending approval`
4. `<byRoute.manual_review> manual review`
5. `<injectionFlagged> prompt injection flagged` (this wording is fixed for every count)
6. `<skipped> skipped`
7. `<failed> failed`
8. `Estimated manual time saved: ~<byRoute.auto × minutes> min (<minutes> min per auto-routed invoice)`

`minutes` is the constructor argument `minutesPerInvoice`, `4` when it is not given. Only auto-routed invoices count
towards the estimate. The `items` list of the report is not used.

Acceptance criteria: see `acceptance.feature` (`@AC1`–`@AC4`).

## Edge cases
- `processed` 1 → singular `invoice` (`@AC3`); 0 → plural `invoices` (`@AC4`).
- Durations below one second round to one decimal (`950` → `1.0`, `@AC3`).
- All counts 0 → every part shows `0`, saved time `~0 min` (`@AC4`).

## Out of scope
Localisation, colours, multi-line output, printing the line (the caller prints it), validation of
`minutesPerInvoice`. Decisions: see `decisions.md` (none).
