# Decisions for TASK-021

D1: An item that fails after its text was redacted reports that text's redaction count in `redactions`, and that count
is included in the run's `redactedValues`. This covers a routing failure and an error thrown after redaction, including
the error `toolset.open` throws for a case that is already open: the pre-opened `"01-nimbus-cloud.pdf"` case fails
with `redactions` `2`. Only items that fail before redaction (reading or extraction errors) report `0`. Why: the task
names `0` only for items that "failed before redaction", and the values were removed before the failure.

D2: The CLI prints `Sensitive values redacted before the model: <redactedValues>` directly after the run summary line
and before any evaluation lines. It prints the line on every run that processes invoices, including when the count is
`0`. Why: the task places the line right after the summary, and evaluation output (TASK-018 D5) still comes after the
summary.
