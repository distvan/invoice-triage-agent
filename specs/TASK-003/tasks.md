# Tasks: TASK-003 Decision validator

- [ ] T1: Create `tests/decision-validator.test.ts` with the imports, `TODAY`, the shared `validator`, and the
      `validDecision()` / `withField()` helpers (plan.md, Testing approach).
- [ ] T2: Write the tests for @AC1, @AC9, @AC12, @AC13, @AC16 (accepted decisions, canonical vendor, trimming).
- [ ] T3: Write the tests for @AC2, @AC3, @AC17 (shape: not an object, missing and unknown fields, field order).
- [ ] T4: Write the tests for @AC4–@AC8, @AC10, @AC14, @AC15, @AC18 (value rules, error order, boundaries).
- [ ] T5: Write the tests for @AC11 (input unchanged) and @AC19 (invalid `today`).
- [ ] T6: Create `src/decision-validator.ts`: the two exported types, the constants and the helpers
      `isPlainObject`, `isValidDate`, `hasAtMostTwoDecimals`, `trimmedText`, `describe`.
- [ ] T7: Add `DecisionValidator` with its private fields and the constructor `today` check (D14), with `/** */` comments.
- [ ] T8: Implement `validate` rules 1–2 (object check, missing then unknown fields).
- [ ] T9: Implement the value rules 3–9 (skipped for missing fields, D4) and rule 10 (D11).
- [ ] T10: Build the success result (new object, canonical vendor, trimmed texts, D13).
- [ ] T11: Run the gate locally if possible: `node --test`, `tsc`, `biome ci`; fix every finding (no `any`, no `!`).
