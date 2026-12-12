# TASK-025: Record the first submission and the final decision per invoice

## Context
Field-accuracy evaluation (TASK-026) needs, per invoice, the model's first `submit_decision` arguments (raw reading,
before correction) and the final validated decision the harness acted on. Large runs (TASK-027) must save each item
as soon as it is final so an interrupted run can be resumed. Routing, ledger and registry behaviour is unchanged.

## User stories
- As an evaluator, I want each case to return the arguments of its first `submit_decision` call, so I can measure how
  accurate the model's unassisted reading was.
- As an evaluator, I want each item of the run report to carry the final decision and the first submission.
- As an operator of a large run, I want a callback per finished item, in processing order, so items can be persisted
  immediately; a failing callback must not stop the run.

## Behaviour
1. `CaseResult.firstSubmission` (toolset): the arguments exactly as received by the first `submit_decision` call of
   the case, valid or not; `null` when the case had no call (see decisions.md D5).
2. `ItemReport.decision`: the decision of the closed case (`CaseResult.decision`); `null` when there was none, when
   extraction failed, for skipped items, and for items that failed before the case was closed (decisions.md D2).
3. `ItemReport.firstSubmission`: the closed case's `firstSubmission`; `null` in the same cases as in 2 except that an
   invalid-only submission is still reported (decisions.md D1).
4. `PipelineDeps.onItem` (optional): awaited once per item right after it is final (processed, skipped or failed), in
   processing order, before the next file starts (decisions.md D4). If it throws, that item becomes `"failed"` like
   any other per-file error and the run continues (decisions.md D3). Without `onItem` the pipeline behaves as before.
5. All existing behaviour (routes, reasons, ledger, registry, counts, duration) is unchanged; the run report counts
   an item failed by `onItem` as failed.

Acceptance criteria and edge cases: see `acceptance.feature` (@AC1–@AC5 from the task, @AC6–@AC9 edge cases).

## Edge cases
- Agent run fails before any submission: `decision` and `firstSubmission` are `null`.
- Only an invalid submission: `decision` `null`, `firstSubmission` = those arguments (D1).
- Routing failure after a decision: failed item keeps `decision`/`firstSubmission` (D2).
- `onItem` throws a non-Error value: reason is `String(value)` (D3).
