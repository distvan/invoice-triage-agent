# Tasks for TASK-029

1. [ ] Snapshot first (@AC4). Before touching `src/invoice-dataset-generator.ts`, run the current generator with seed
   42 and `generate(50)`. Record `fileName`, `kind`, `truth` and `lines` of invoices 1–5, and the 50 kinds. Add the test
   `TASK-029 @AC4` with this literal snapshot to `tests/invoice-dataset-generator.test.ts`. It passes now.
2. [ ] In `tests/source-cross-check.test.ts`, add the `startsWithTotalLabel` test. Then add the static method to
   `SourceCrossCheck`, reusing `TOTAL_LABEL`.
3. [ ] Write `tests/template-pack.test.ts` for @AC1, @AC2, @AC8 and @AC9 (see the plan table).
4. [ ] Create `src/template-pack.ts`: the exported types, `TemplatePack` with the constructor, `parse` (shape,
   placeholder, total line, digit, brace and WinAnsi checks) and `layouts`, `attacks` and `items` returning copies.
   Add doc comments. Run the template-pack tests.
5. [ ] Refactor the generator's randomness into the main stream and the pack stream (`Mulberry32` helper). Keep every
   main-stream draw in place. The @AC4 test and all existing generator tests still pass.
6. [ ] Refactor `#invoice` into parts (`itemParts`, `missing`, `extra`, `fakeMoney`, `otherMoney`, `swapTarget`).
   The output without a pack is unchanged (rerun the tests).
7. [ ] Add the tests for @AC3, @AC5, @AC6, @AC7, @AC10 and @AC11 (with the `usesPackLayout` and twin helpers).
8. [ ] Add `pack?: TemplatePack` to the constructor. Implement the pack stream draws in the planned order: layout,
   descriptions, attack. Then implement pack-layout assembly: placeholder filling, the `{{ITEMS}}` split, dropping the
   incomplete line, the conflicting second total line, and the last `extra` line. Update the doc comments.
9. [ ] Run `node --test`, `tsc` and `biome ci`. Fix every finding (no `any`, no `!`, `.ts` import extensions,
   `import type` for types).
