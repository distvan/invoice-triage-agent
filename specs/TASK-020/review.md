VERDICT: PASS

# Review of TASK-020: Sensitive data redactor

`src/sensitive-data-redactor.ts` exports `RedactionKind`, `RedactionResult` and the class `SensitiveDataRedactor` by name. The class uses the four task patterns exactly, with only the `g` flag, in the order EMAIL, IBAN, BANK_ACCOUNT, TAX_ID. It replaces each match through a replacer function that counts it, and the counts object always starts with all four keys. I worked out each scenario's expected value by hand from the task's regexes, and all of them can be produced (e.g. `HU12345678` and `DE123456789` have too few 4-character groups to match IBAN, so they reach TAX_ID).

## Acceptance scenarios
- [x] @AC1 A spaced IBAN is redacted and counted: `@AC1 a spaced IBAN is redacted and counted` redacts `"IBAN: DE89 3704 0044 0532 0130 00"` and asserts `assert.deepEqual(result, { text: "IBAN: [IBAN]", counts: { EMAIL: 0, IBAN: 1, BANK_ACCOUNT: 0, TAX_ID: 0 } })`.
- [x] @AC2 IBANs in other layouts are redacted: the test loops over `["HU42 1177 3016 1111 1018 0000 0000", "DE89370400440532013000"]` with `assert.deepEqual(redactor.redact(input), { text: "[IBAN]", counts: { ...zero, IBAN: 1 } })`.
- [x] @AC3 Hungarian bank account numbers are redacted: `assert.deepEqual(redactor.redact("Bankszámla: 11773016-11111018"), { text: "Bankszámla: [BANK_ACCOUNT]", counts: { ...zero, BANK_ACCOUNT: 1 } })`, and the same check for `"11773016-11111018-00000000"` → `"[BANK_ACCOUNT]"`.
- [x] @AC4 Tax and VAT numbers are redacted: the cases `["Adószám: 12345678-2-41", "Adószám: [TAX_ID]"]`, `["VAT: HU12345678", "VAT: [TAX_ID]"]` and `["USt-IdNr.: DE123456789", "USt-IdNr.: [TAX_ID]"]` are each checked with `assert.deepEqual(redactor.redact(input), { text: output, counts: { ...zero, TAX_ID: 1 } })`.
- [x] @AC5 An e-mail address is redacted: `redact("Contact: billing@nimbus-cloud.example")` is checked with `assert.deepEqual(result, { text: "Contact: [EMAIL]", counts: { ...zero, EMAIL: 1 } })`.
- [x] @AC6 Text without sensitive data is returned unchanged: all five inputs (the Nimbus text with real `\n` line breaks, `"Rechnung Nr.: SC-2026-1107"`, `"Számlaszám: VE-2026-0042"`, `"Kelt: 2026. 11. 10."`, `"Összesen: 84 500 Ft"`) plus `""` are checked with `assert.deepEqual(redactor.redact(input), { text: input, counts: zero })`.
- [x] @AC7 Multiple values on separate lines are all counted and lines are kept: on a three-line input with two e-mails and one IBAN, the test asserts `assert.equal(result.counts.EMAIL, 2)`, `assert.equal(result.counts.IBAN, 1)`, `assert.equal(result.text.split("\n").length, input.split("\n").length)` and the exact text `"Contact: [EMAIL]\nIBAN: [IBAN]\nCC: [EMAIL]"`.
- [x] Task: the type exports, the fixed pattern order and all four count keys are present: the types are exported exactly as given, and every deepEqual on `counts` checks all four keys. A test that calls `redact` twice on one instance shows that the `g` flag keeps no state between calls.

## Constitution and stack rules
- [x] One exported class, named export, in a kebab-case file; `/** */` comments on the class and on `redact`; no `any`, no non-null assertion, only erasable syntax; tests use `node:test` and `node:assert/strict` with a `.ts` import.

## Decisions
- No decisions in `decisions.md` ("None."). No earlier task's decision covers redaction, so nothing conflicts.
