# TASK-025: Record the first submission and the final decision per invoice

## Description
To measure field accuracy, the evaluation needs, per invoice, both what the model submitted first (its raw reading,
before any correction) and the final validated decision the harness acted on. Today the toolset keeps only the last
validated decision and the pipeline reports neither. A large run also needs to save each item as soon as it is done,
so an interrupted run can be resumed.

1. `src/triage-toolset.ts`: `CaseResult` gets `firstSubmission: unknown` – the arguments exactly as received by the
   first `submit_decision` call of the case (also when they failed validation), or `null` when there was no call.
2. `src/triage-pipeline.ts`:
   - `ItemReport` gets `decision: InvoiceDecision | null` (the decision from the closed case; `null` when there was
     none, when extraction failed, or for skipped items) and `firstSubmission: unknown` (`null` in the same cases).
   - `PipelineDeps` gets an optional `onItem?: (item: ItemReport) => Promise<void>`, awaited once for every item right
     after it is final (processed, skipped or failed), in processing order. An error thrown by `onItem` fails that
     item like any other error (existing rule) but does not stop the run.
Update existing tests that build `CaseResult`, `ItemReport` or `PipelineDeps`.

## Scope
Nothing else changes: routing, ledger and registry behave as before. Behaviour these rules do not state needs no
extra decision, code path or test.

## Acceptance Criteria
1. A case whose first submission is `{ vendor: "x" }` (fails validation) followed by a correct decision returns `firstSubmission` deep-equal to `{ vendor: "x" }` and the correct decision.
2. A case with no `submit_decision` call returns `firstSubmission` `null` and `decision` `null`.
3. In a pipeline run of `"01-nimbus-cloud.pdf"` with a fake provider that submits a correct decision, the item has `decision.invoiceNumber` `"NC-98421"` and `firstSubmission` equal to the submitted arguments.
4. A skipped item and an item whose extraction failed have `decision` `null` and `firstSubmission` `null`.
5. With an `onItem` that records file names, a run over three files records the three names in processing order; an `onItem` that throws for the first file makes that item `"failed"` and the other two are still processed.
