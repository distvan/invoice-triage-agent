# Decisions for TASK-025

D1: An item's `firstSubmission` is the case's `firstSubmission` whenever the agent was asked (the case was opened and
closed), also when no decision passed validation: a case whose only call was invalid gives `decision` `null` and that
call's arguments as `firstSubmission`. It is `null` only when there was no `submit_decision` call, the extraction
failed, the item was skipped, or the item failed before its case was closed. Why: the first submission is the model's
raw reading and is most valuable exactly when it failed validation.

D2: A `"failed"` item keeps the `decision` and `firstSubmission` of its case when the failure happened after the case
was closed (routing failure, ledger or registry error, or an error thrown by `onItem`); it has `null` for both when the
failure happened earlier. Why: this follows the existing rule that a failed item keeps its injection flag and
redaction count (TASK-014 D5, TASK-021).

D3: When `onItem` throws for an item, the reported item becomes `"failed"` exactly as for any other error of that file:
`reasons` is only the error message (`String(value)` for a non-Error value), `route` and `storedAs` are absent, and the
injection flag, redaction count, `decision` and `firstSubmission` are kept (D2). The work already done for the file
(filing, ledger row, registry entry) is not undone. `onItem` is not called a second time with the failed item. Why: the
task says `onItem` is awaited once per item and its error fails the item like any other error.

D4: `onItem` receives the same item value that is put into the run report (unless D3 replaces it), and it is awaited
before the next file is started. Why: this is what lets an interrupted run be resumed from the saved items.

D5: `firstSubmission` is the first call's argument value itself, not a copy; a later call never replaces it, and calls
after acceptance or after the attempts ran out do not count as first because an earlier call exists. A call for an
unknown session belongs to no case and records nothing. Why: "exactly as received" by the first call of the case.
