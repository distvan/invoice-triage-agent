# Tasks for TASK-027

- [ ] 1. Create `tests/item-log.test.ts` with the tests for @AC1–@AC5 from the table in `plan.md`. They fail at first
      because `src/item-log.ts` does not exist yet.
- [ ] 2. Create `src/item-log.ts` with `export class ItemLog` and `static parse(content: string): ItemReport[]`, as in
      the plan: split the lines, strip `\r`, skip blank lines, report the 1-based line number on invalid JSON, keep the
      Map order, and never let a skipped line replace an existing one. Add `/** */` comments to the class and to
      `parse`.
- [ ] 3. Run `node --test tests/item-log.test.ts`. All tests pass.
- [ ] 4. In `src/cli.ts`, generalise the argument parsing: add the value flags (`--eval`, `--dataset`, `--seed`,
      `--scale-eval`), the `flagValue` helper, `noPack`, and a `rootArg` that skips all flag values.
- [ ] 5. In `src/cli.ts`, add the `--dataset` branch after `--samples` and before the env checks: validate the values
      (exit 2 with the usage message), load the pack with a URL relative to `import.meta.url` unless `--no-pack` is
      given, generate, write `dataset.json` (wx), then the PDFs into `incoming/` (wx), and print the summary line.
- [ ] 6. In `src/cli.ts`, add `parseDataset` and load the dataset before `Harness.start`.
- [ ] 7. In `src/cli.ts`, create `eval/` and `items.jsonl` before the pipeline and pass `onItem`, which appends one
      JSON line per item.
- [ ] 8. In `src/cli.ts`, after the existing output: `ItemLog.parse` the log, run `ScaleEvaluator.evaluate`, write
      `report.md` and `report.json`, and print the report. The exit code is not changed.
- [ ] 9. Run `tsc` (project config) and `biome ci`. Both are clean: no `any`, no `!`, unused imports removed, and
      type-only imports marked.
- [ ] 10. Run `node --test` on all `tests/**/*.test.ts`. Everything passes, the earlier tests included.
