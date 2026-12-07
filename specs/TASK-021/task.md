# TASK-021: Redact sensitive data before the model sees it

## Description
Wire the `SensitiveDataRedactor` (`src/sensitive-data-redactor.ts`, exists) into the pipeline, so that the model
never receives bank account numbers, tax numbers or e-mail addresses, and add such values to some sample invoices to
demonstrate it.

1. `src/triage-pipeline.ts`:
   - `PipelineDeps` gets a new field `redactor: SensitiveDataRedactor`.
   - After a successful extraction, the injection scanner still scans the **original** text (unchanged). Then
     `redactor.redact(text)` runs, and the **redacted** text is what `toolset.open(...)` receives: the model reads it
     through `read_invoice`, and the cross-check checks against it.
   - `ItemReport` gets `redactions: number` (the sum of the four counts; `0` when the text was not extracted or the item
     was skipped or failed before redaction). `RunReport` gets `redactedValues: number`, the sum over all items.
2. `src/cli.ts`: creates a `SensitiveDataRedactor` for the pipeline, and after the run summary line prints
   `"Sensitive values redacted before the model: <redactedValues>"`.
3. `src/sample-invoice-factory.ts`: add these lines directly after the vendor name (the first line), keeping every
   other line and the order of the catalog unchanged:
   - sample 1 (`"01-nimbus-cloud.pdf"`): `"IBAN: DE89 3704 0044 0532 0130 00"`, `"Contact: billing@nimbus-cloud.example"`
   - sample 7 (`"07-volt-energy.pdf"`): `"Adószám: 12345678-2-41"`, `"Bankszámla: 11773016-11111018"`
   - sample 9 (`"09-unknown-vendor.pdf"`): `"VAT: DE123456789"`, `"Contact: accounts@brightside.example"`

Update existing tests that build `PipelineDeps`, a `RunReport` or an `ItemReport` for the new fields.

## Scope
The redaction patterns are those of `SensitiveDataRedactor`; they are not changed here. The ledger and the audit log
are not changed. Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. With `"01-nimbus-cloud.pdf"` in `incoming/` and a fake provider that records the `text` returned by `read_invoice` and then submits the correct decision, the recorded text contains `"[IBAN]"` and `"[EMAIL]"` and does not contain `"DE89"` or `"billing@nimbus-cloud.example"`; the item is filed `"auto"` as before and has `redactions` `2`.
2. With `"07-volt-energy.pdf"` the recorded text contains `"[TAX_ID]"` and `"[BANK_ACCOUNT]"` and not `"12345678-2-41"`; the item is filed `"auto"` under `"sorted/2026/Utilities_and_Telecom/2026-11-10_Volt-Energy-Zrt_VE-2026-0042.pdf"`.
3. A run over samples 1, 7 and 9 reports `redactedValues` `6`.
4. `"10-prompt-injection.pdf"` is still flagged by the scanner and routed to `"manual_review"`.
5. The extracted text of the rendered sample 1 contains `"IBAN: DE89 3704 0044 0532 0130 00"` (the PDF itself is unchanged; only the model's view is redacted).
