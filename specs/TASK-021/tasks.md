# Tasks for TASK-021

1. [ ] `tests/sample-invoice-factory.test.ts`: add the TASK-021 @AC5 test (the extracted text of 01 contains the IBAN line).
2. [ ] `src/sample-invoice-factory.ts`: insert the two new lines after the vendor line of samples 01, 07 and 09
   (spec.md behaviour 5). Change nothing else.
3. [ ] `tests/triage-pipeline.test.ts`:
   - Add `redactor` to `setup`.
   - Add the Volt Energy decision to `DECISIONS`.
   - Add the `"read-then-submit"` behaviour and `Env.readTexts`.
4. [ ] `tests/triage-pipeline.test.ts`: add the TASK-021 @AC1, @AC2, @AC3, @AC4, @AC6 and @AC7 tests (plan.md
   table).
5. [ ] `tests/triage-pipeline.test.ts`: update the existing `deepEqual`s:
   - items: `redactions` (`0` or `2`, as listed in plan.md),
   - @AC10: `redactedValues: 0`.
6. [ ] `tests/eval-runner.test.ts` and `tests/run-summary.test.ts`: add `redactedValues` and `redactions` to the
   report and item literals and helpers.
7. [ ] `src/triage-pipeline.ts`:
   - Add the new fields to `ItemReport`, `RunReport`, `PipelineDeps` and `FileState`.
   - Change the flow to scan the original text, then redact, then set `state.redactions`, then open the case with the
     redacted text.
   - Fill `redactions` on every returned item, including the `catch` item.
   - Sum `redactedValues` in `run()`.
   - Update the class doc comment.
8. [ ] `src/cli.ts`:
   - Pass `redactor: new SensitiveDataRedactor()`.
   - Print `Sensitive values redacted before the model: <redactedValues>` directly after the summary line, before
     the eval block.
9. [ ] Confirm that `node --test`, `tsc` and `biome ci` all pass, and that `tests/data/` and the QA configuration are
   untouched.
