# Tasks: TASK-009 Sample invoice generator

- [ ] 1. Create `tests/sample-invoice-factory.test.ts` with the imports and the `textOf` helper from plan.md.
- [ ] 2. Write the @AC1 test (catalog size, first and last file name).
- [ ] 3. Write the @AC2–@AC5 tests (extracted text of samples 1, 7, 10, 11) with the quoted values written literally.
- [ ] 4. Write the @AC6 test (temporary directory, returned names in catalog order, 12 files, second call rejects,
      cleanup in `finally`).
- [ ] 5. Write the @AC7 (one A4 page) and @AC8 (every sample renders and extracts, 1 page, first line present) tests.
- [ ] 6. Create `src/sample-invoice-factory.ts`: `SampleInvoice` type, layout constants, and `CATALOG` copied verbatim
      from the task table (12 entries, table order).
- [ ] 7. Implement `static catalog()` returning `CATALOG`.
- [ ] 8. Implement `render(sample)`: A4 page `[595, 842]`, Helvetica size 11, x 50, y `790 - 16 * i`, `doc.save()`.
- [ ] 9. Implement `writeAll(directory)`: sequential render + `writeFile(join(directory, fileName), bytes, { flag: "wx" })`,
      errors not caught, return the names in order.
- [ ] 10. Add `/** */` comments to the class and its public methods; check no `any`, `!`, `enum`, default export.
- [ ] 11. Run the gate: `node --test`, `tsc`, `biome ci` all pass.
