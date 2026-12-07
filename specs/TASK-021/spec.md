# TASK-021: Redact sensitive data before the model sees it

## Context
`SensitiveDataRedactor` (`src/sensitive-data-redactor.ts`) already exists and is tested. It is not used yet. This
task wires it into `TriagePipeline` so the agent never reads IBANs, Hungarian bank account numbers, tax/VAT numbers
or e-mail addresses. It also adds such values to three sample invoices to demonstrate the redaction. The redaction
patterns, the ledger, the audit log and `RunSummary` do not change.

## User stories
- As the invoice owner, I want sensitive values removed from the text the LLM receives, so that they never leave the
  machine through the model provider.
- As the operator, I want to see how many values were redacted per invoice and per run.
- As a reviewer, I want the samples to contain such values, so that a demo run shows the redaction working.

## Behaviour
1. Pipeline, per file. The existing order stays the same up to extraction. After a successful extraction:
   1. The injection scanner scans the **original** extracted text, unchanged.
   2. `redactor.redact(originalText)` runs.
   3. `toolset.open(fileName, fileName, redacted.text)` receives the **redacted** text. As a result, `read_invoice`
      returns the redacted text and the cross-check of `submit_decision` checks against the redacted text.
2. `ItemReport.redactions` is the sum of the four counts (`EMAIL + IBAN + BANK_ACCOUNT + TAX_ID`). It is `0` for:
   - a skipped item,
   - an item whose extraction failed,
   - an item that failed before redaction.

   An item that fails after redaction keeps its count (see decisions.md D1).
3. `RunReport.redactedValues` is the sum of `redactions` over all items.
4. The CLI passes a `new SensitiveDataRedactor()` to the pipeline. It prints
   `Sensitive values redacted before the model: <redactedValues>` after the run summary line (see decisions.md D2).
5. Sample catalog: the new lines are inserted directly after line 1 (the vendor name), in the order given. All other
   lines and the catalog order stay the same.
   - Sample 01 gets `IBAN: DE89 3704 0044 0532 0130 00` and `Contact: billing@nimbus-cloud.example`.
   - Sample 07 gets `Adószám: 12345678-2-41` and `Bankszámla: 11773016-11111018`.
   - Sample 09 gets `VAT: DE123456789` and `Contact: accounts@brightside.example`.

   Each of the three samples yields exactly 2 redactions (01: IBAN + EMAIL; 07: TAX_ID + BANK_ACCOUNT; 09: TAX_ID +
   EMAIL). Their invoice number, date, total and currency lines are unchanged, so the cross-check still passes.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC5 come from the task; @AC6–@AC7 are edge cases).

The CLI output line (behaviour 4) is not a scenario. `src/cli.ts` runs `main()` on import and needs a live model, so
QA verifies the line by reviewing the code.

## Edge cases
- A text without sensitive values is passed on unchanged, and its item has `redactions` `0`. Example: sample 10.
- An item flagged as an injection is still redacted, and its count is reported.
- A skipped item or an extraction failure has `0` redactions (@AC6).
- A failure after redaction (a routing failure, or `toolset.open` throwing) keeps the count (@AC7, D1).
