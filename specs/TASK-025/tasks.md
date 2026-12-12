# Tasks for TASK-025

1. [ ] `tests/triage-toolset.test.ts`: add `firstSubmission` to the existing `close` deep-equals (plan §3) and add the
       TASK-025 @AC1 and @AC2 tests.
2. [ ] `src/triage-toolset.ts`: add `firstSubmission` to `CaseResult`, `submitted`/`firstSubmission` to `Case`, record
       the first call in `#submitDecision` before the accepted/attempts checks, return it from `close`; update doc comment.
3. [ ] Run `node --test tests/triage-toolset.test.ts` and `tsc`; all green.
4. [ ] `tests/triage-pipeline.test.ts`: add behaviour `"invalid-only"`, `Options.onItem`, update
       the existing deep-equal item literals (plan §3), add TASK-025 @AC3–@AC9 tests.
5. [ ] `tests/eval-runner.test.ts` (and any other `ItemReport` literal, e.g. `tests/run-summary.test.ts`): add
       `decision: null, firstSubmission: null` defaults.
6. [ ] `src/triage-pipeline.ts`: new `ItemReport` fields, optional `PipelineDeps.onItem`, extended `FileState`,
       set state after `close`, fill the fields in skipped / routing-failure / processed returns, add `#failedItem`
       and use it in the existing catch.
7. [ ] `src/triage-pipeline.ts` `run()`: await `onItem` once per item before pushing it; on error replace the item with
       `#failedItem(...)`; update the doc comment.
8. [ ] Run the full gate: `node --test`, `tsc`, `biome ci`; fix every finding.
