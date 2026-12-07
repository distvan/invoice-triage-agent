# Tasks for TASK-020

- [ ] 1. Create `tests/sensitive-data-redactor.test.ts` with one test per `@AC1`…`@AC7` as listed in `plan.md`
      (plus the repeat-call test), importing from `../src/sensitive-data-redactor.ts`.
- [ ] 2. Create `src/sensitive-data-redactor.ts`: export `RedactionKind` and `RedactionResult` types exactly as in the task.
- [ ] 3. Add the ordered `RULES` list (EMAIL, IBAN, BANK_ACCOUNT, TAX_ID) with the task's regexes, flag `g` only.
- [ ] 4. Add `export class SensitiveDataRedactor` with `redact(text: string): RedactionResult` using a replacer
      function that increments `counts[kind]` and returns `[KIND]`; all four counts initialised to 0.
- [ ] 5. Add `/** */` docblocks to the class and `redact`.
- [ ] 6. Run `node --test`, `tsc` and `biome ci`; fix any finding (no `any`, no `!`).
