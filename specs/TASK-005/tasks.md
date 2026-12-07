# Tasks: TASK-005

- [ ] 1. Create `tests/injection-scanner.test.ts` with the imports and the `scanner` instance, and one test per
      scenario @AC1–@AC16 as mapped in `plan.md`. Write every quoted value literally, keeping the escapes as escapes.
- [ ] 2. Create `src/injection-scanner.ts` with `export type InjectionScanResult` and the documented
      `export class InjectionScanner`. Its docblock must say the scanner is a heuristic signal, not a guarantee.
- [ ] 3. Implement `normalise`: remove the zero-width characters with `replaceAll` (no character class), lower-case
      the text, and collapse `\s+` into one space.
- [ ] 4. Implement `word` (boundary `(?<![\p{L}0-9])` … `(?![\p{L}0-9])`) and `near` (`.{0,40}` between the two
      words). Build the five `RULES` in the task's order with the flags `"su"`.
- [ ] 5. Implement `scan`: filter `RULES` by `pattern.test(normalised)`, map them to names, and set
      `flagged = matches.length > 0`.
- [ ] 6. Run the gate locally if possible (`node --test`, `tsc`, `biome ci`). Fix every type error and lint finding:
      no `any`, no `!`, no unused symbols.
