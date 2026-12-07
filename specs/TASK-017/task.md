# TASK-017: An agent failure always forces manual review

## Description
Today (`src/triage-pipeline.ts`, Planner decision D4 of TASK-014) a decision the agent submitted and the harness
accepted is still used when the agent session afterwards fails (`provider.decide` rejects, e.g. a timeout before the
final answer): such an invoice can be filed `auto` or `pending_approval`. A finance process should not file an invoice
automatically from a run that did not end cleanly. This task makes the pipeline stricter: whenever `decide` rejects,
the invoice goes to manual review, whatever decision was accepted.

Change `TriagePipeline.run()` in `src/triage-pipeline.ts`:

- When `provider.decide` rejects, the item's route is `"manual_review"`, even if the toolset returned an accepted,
  cross-checked decision and the review policy would choose `"auto"` or `"pending_approval"`.
- The policy still runs as before; the item's `reasons` are `"agent run failed: <message>"` first, then the policy's
  reasons (unchanged order).
- The file is filed under the manual-review path built from the file name only (`needs_manual_review/<stem>.pdf`),
  like every other manual-review invoice.
- The ledger row and the registry entry record the route `"manual_review"`. The ledger still records the decision's
  values (vendor, amount, reasoning, ...) when there was one, so a reviewer sees what the agent proposed.
- Nothing else changes. Update the existing test of TASK-014 decision D4 to the new behaviour. `specs/TASK-014/` stays as it is; this
  task's own spec records the change.

## Scope
Only the handling of a rejected `decide` changes. The `ReviewPolicy` class and its rules are not changed. Behaviour
these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. With `"01-nimbus-cloud.pdf"` in `incoming/` and a fake provider that submits the correct decision (accepted) and then rejects with `new Error("timeout")`, the item is `"processed"` with route `"manual_review"`, `storedAs` `"needs_manual_review/01-nimbus-cloud.pdf"` and reasons `["agent run failed: timeout"]`.
2. In that run the ledger row has the route `manual_review` and still contains the vendor `Nimbus Cloud Ltd.` and the amount `145.50`.
3. With `"05-paperclip-laptop.pdf"`, a correct accepted decision and a rejection with `new Error("timeout")`, the route is `"manual_review"` and the reasons are `["agent run failed: timeout", "amount above approval threshold (500 EUR)"]`.
4. A provider that submits the correct decision and resolves normally still files `"01-nimbus-cloud.pdf"` as `"auto"` under `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`.
5. `report.byRoute` counts the item of criterion 1 under `manual_review`.
