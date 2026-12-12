# Tasks for TASK-026

- [ ] 1. Create `tests/scale-evaluator.test.ts` with the helpers `truth`, `entry` and `item` (see plan.md, Testing approach).
- [ ] 2. Add the `wilson` tests (@AC1, @AC9).
- [ ] 3. Create `src/scale-evaluator.ts` with the exported types (exactly as in task.md) and `ScaleEvaluator.wilson` with the clamping and exact ends. Run the tests.
- [ ] 4. Add the field-matching and safety tests (@AC3, @AC6, @AC10, @AC11).
- [ ] 5. Implement `evaluate`: the last-item map, `#matches` (vendor, date, amount, currency, invoiceNumber, category), `#wrongReason` with its order of checks, `safety` (`wrongAuto`, `ruleOfThree`, `exactUpper95`). Run the tests.
- [ ] 6. Add the tests for efficiency, accuracy and errorFate (@AC4, @AC5, @AC14, @AC16, @AC13).
- [ ] 7. Implement efficiency, accuracy (first submission read as an object, D3) and errorFate (D2, D4). Run the tests.
- [ ] 8. Add the tests for byKind and byGroup (@AC2, @AC8, @AC12, @AC15).
- [ ] 9. Implement byKind and byGroup (lazy keys, D5; `exactUpper95` per group). Run the tests.
- [ ] 10. Add the `format` test (@AC7). Implement `format` following the layout in decisions.md D6.
- [ ] 11. Add `/** */` docs on the class and on `wilson`, `evaluate` and `format`. Make sure there is no `any`, no `!` and no default export.
- [ ] 12. Run `node --test tests/scale-evaluator.test.ts`, `tsc` and `biome ci`. All must pass.
