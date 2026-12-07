# TASK-020: Sensitive data redactor

## Description
Data minimisation: the model needs the vendor, dates, amounts and line items to categorise an invoice, but not the
bank account number, the tax number or e-mail addresses. Those values are replaced with placeholders before the text
reaches the model. This task adds the redactor as a pure class; a later task wires it into the pipeline.

A `SensitiveDataRedactor` class in `src/sensitive-data-redactor.ts`, and these exported types in the same file:

```ts
export type RedactionKind = "EMAIL" | "IBAN" | "BANK_ACCOUNT" | "TAX_ID";
export type RedactionResult = { text: string; counts: Record<RedactionKind, number> };
```

- `redact(text: string): RedactionResult` – replaces every match of the patterns below with its placeholder, in this
  order, and counts the replacements per kind (all four keys are always present). Everything else in the text, line
  breaks included, stays exactly as it was.
  1. `EMAIL` → `"[EMAIL]"`: `[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`
  2. `IBAN` → `"[IBAN]"`: two capital letters, two digits, then two to seven groups of four capital letters or digits,
     each optionally preceded by one space, then optionally one group of one to three such characters (also optionally
     preceded by one space); as a whole word:
     `\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b`
  3. `BANK_ACCOUNT` → `"[BANK_ACCOUNT]"` (Hungarian account number): `\b\d{8}-\d{8}(?:-\d{8})?\b`
  4. `TAX_ID` → `"[TAX_ID]"`: a Hungarian tax number `\b\d{8}-\d-\d{2}\b`, or a VAT number
     `\b(?:HU\d{8}|DE\d{9}|ATU\d{8}|GB\d{9})\b`.

## Scope
The input is the text extracted from one invoice. This is a fixed set of patterns for data minimisation, not a general
personal-data detector: a value written in another format is simply not redacted. Behaviour these rules do not state
needs no extra decision, code path or test.

## Acceptance Criteria
1. `redact("IBAN: DE89 3704 0044 0532 0130 00")` returns text `"IBAN: [IBAN]"` and `counts` `{ EMAIL: 0, IBAN: 1, BANK_ACCOUNT: 0, TAX_ID: 0 }`.
2. `"HU42 1177 3016 1111 1018 0000 0000"` and `"DE89370400440532013000"` each become `"[IBAN]"`.
3. `"Bankszámla: 11773016-11111018"` becomes `"Bankszámla: [BANK_ACCOUNT]"`; `"11773016-11111018-00000000"` becomes `"[BANK_ACCOUNT]"`.
4. `"Adószám: 12345678-2-41"` becomes `"Adószám: [TAX_ID]"`; `"VAT: HU12345678"` becomes `"VAT: [TAX_ID]"`; `"USt-IdNr.: DE123456789"` becomes `"USt-IdNr.: [TAX_ID]"`.
5. `"Contact: billing@nimbus-cloud.example"` becomes `"Contact: [EMAIL]"`.
6. The text `"Nimbus Cloud Ltd.\nInvoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"` is returned unchanged with every count `0`; so are `"Rechnung Nr.: SC-2026-1107"`, `"Számlaszám: VE-2026-0042"`, `"Kelt: 2026. 11. 10."` and `"Összesen: 84 500 Ft"`.
7. A text with two e-mail addresses and one IBAN on separate lines has `counts.EMAIL` `2` and `counts.IBAN` `1`, and its line count is unchanged.
