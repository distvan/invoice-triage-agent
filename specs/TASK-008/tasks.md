# Tasks: TASK-008 PDF text extraction

1. [ ] Create `tests/invoice-text-extractor.test.ts` with the imports and the `makePdf(...)` helper from plan.md.
2. [ ] Add the pre-parse tests: @AC2, @AC6 (both inputs).
3. [ ] Create `src/invoice-text-extractor.ts` with `ExtractionResult`, the class, the `#maxBytes`/`#maxPages` fields,
       the constructor (defaults 1048576 / 5) and the size and header checks of `extract`, each with a `/** */` comment.
4. [ ] Add the parsing tests: @AC1 (including the D2 bytes-unchanged check), @AC3, @AC4, @AC5, @AC7, @AC8.
5. [ ] Implement the rest of `extract`: open a copy of the bytes with `getDocumentProxy` inside `try`, page check
       before `extractText(pdf, { mergePages: true })`, any `unpdf` failure → `"PDF could not be read"`, `\r\n`/`\r`
       → `\n` + trim, empty → no-text error, success result.
6. [ ] Check: no `any`, no `!`, no `enum`/parameter properties, `.ts` extension on the relative import, `extract`
       cannot throw; run `node --test`, `tsc` and `biome ci` clean.
