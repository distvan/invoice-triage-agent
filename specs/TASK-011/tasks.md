# Tasks for TASK-011

- [ ] 1. Create `tests/processed-registry.test.ts` with the `withDir` helper, the `ENTRY` constant and the tests for
      `@AC1`–`@AC9` as mapped in `plan.md`.
- [ ] 2. Create `src/processed-registry.ts` with `ProcessedEntry`, the class skeleton, the private constructor and
      `/** */` comments.
- [ ] 3. Implement `hash` (`@AC1`).
- [ ] 4. Implement `open`: missing file → empty (`@AC2`), parse error and shape validation → corrupt error
      (`@AC4`, `@AC8`), build the `Map`.
- [ ] 5. Implement `has` and `get`.
- [ ] 6. Implement `record`: update the map, create parent folders, write `<filePath>.tmp`, rename
      (`@AC3`, `@AC5`, `@AC6`, `@AC7`, `@AC9`).
- [ ] 7. Run `node --test`, `tsc` and `biome ci`; fix every finding (no `any`, no `!`, `.ts` import extensions).
