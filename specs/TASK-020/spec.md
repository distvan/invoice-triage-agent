# Spec for TASK-020: Sensitive data redactor

## Context
Data minimisation: before invoice text reaches the model, bank account numbers (IBAN and Hungarian account numbers),
tax/VAT numbers and e-mail addresses are replaced with placeholders. The vendor, dates, amounts and line items stay.
This task delivers only the pure class; wiring it into the pipeline is a later task.

## User stories
- As the project owner, I want sensitive identifiers removed from the invoice text sent to the model, so that the
  model only sees what it needs to categorise the invoice.
- As an auditor, I want to know how many values of each kind were redacted, so that the redaction is traceable.

## Behaviour
`new SensitiveDataRedactor().redact(text)` returns `{ text, counts }`:
- The patterns are applied in this fixed order, each replacing **every** match (global, case-sensitive, exactly the
  regular expressions given in the task):
  1. `EMAIL` → `[EMAIL]`: `[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`
  2. `IBAN` → `[IBAN]`: `\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b`
  3. `BANK_ACCOUNT` → `[BANK_ACCOUNT]`: `\b\d{8}-\d{8}(?:-\d{8})?\b`
  4. `TAX_ID` → `[TAX_ID]`: `\b\d{8}-\d-\d{2}\b` or `\b(?:HU\d{8}|DE\d{9}|ATU\d{8}|GB\d{9})\b`
- A later pattern runs on the output of the earlier ones (so a value already replaced cannot match again; the
  placeholders contain no digits and match none of the patterns).
- `counts` always has all four keys `EMAIL`, `IBAN`, `BANK_ACCOUNT`, `TAX_ID`; each is the number of replacements of
  that kind (0 when none).
- Every character outside a match, line breaks included, is kept as it was.
- The method is pure: no I/O, no state kept between calls; the same input gives the same result.

## Acceptance criteria
See `acceptance.feature` (`@AC1` … `@AC7`, mapping to the task's criteria 1–7).

## Edge cases
- Empty text → `""` with every count 0 (covered by the "unchanged" rule, AC6).
- A value in a format not covered by the patterns (e.g. a lower-case IBAN) is not redacted: the task's scope says other formats are simply left alone.

## Out of scope
Pipeline integration, other personal data (names, addresses, phone numbers), other countries' formats.

## Decisions
None beyond the task (see `decisions.md`).
