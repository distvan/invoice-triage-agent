# Tasks: TASK-004 Source cross-check

- [ ] T1: Create `tests/source-cross-check.test.ts` with the imports, `crossCheck`, `AC1_TEXT`, `decision()` and the
      `NO_AMOUNT` / `NO_DATE` / `NO_INVOICE` prefixes (plan.md, Testing approach).
- [ ] T2: Write the tests for @AC1, @AC2, @AC3, @AC9, @AC18 (AC1 text, message texts and order).
- [ ] T3: Write the tests for @AC10, @AC11 (invoice-number token rule).
- [ ] T4: Write the tests for @AC5, @AC6, @AC12, @AC13 (date forms).
- [ ] T5: Write the tests for @AC4, @AC14, @AC15 (number reading) and @AC7, @AC8, @AC16, @AC17 (currency).
- [ ] T6: Create `src/source-cross-check.ts` with `CrossCheckInput` and `SourceCrossCheck.check` returning the four
      checks in order, with `/** */` comments on the class and `check`.
- [ ] T7: Implement `escapeRegExp` (no `-` escape) and `hasInvoiceNumber` (D1); T3 tests pass.
- [ ] T8: Implement `dateForms` and `hasDate` (D3, D4); T4 tests pass.
- [ ] T9: Implement `textAmountsInCents` and `hasAmount` (D5) and the two-decimal message (D6).
- [ ] T10: Implement `hasCurrency` (D2); all tests pass.
- [ ] T11: Run the gate locally if possible: `node --test`, `tsc`, `biome ci`; fix every finding (no `any`, no `!`).
