VERDICT: PASS

## Acceptance scenarios
- [x] @AC1 A later processed line for the same file replaces the earlier one: the test `@AC1 a later processed line for the same file replaces the earlier one` uses the lines a.pdf/auto, b.pdf/auto and a.pdf/manual_review and asserts `assert.equal(items.length, 2);`, `assert.equal(items[0]?.fileName, "a.pdf");`, `assert.equal(items[0]?.route, "manual_review");` and `assert.equal(items[1]?.fileName, "b.pdf");`. The Map in `ItemLog.parse` keeps the position where a file name first appears (D1).
- [x] @AC2 A skipped line does not replace an earlier processed line: the test `@AC2 ...` uses processed/auto followed by skipped and asserts `assert.equal(items.length, 1);`, `assert.equal(items[0]?.status, "processed");` and `assert.equal(items[0]?.route, "auto");`. The code skips a `"skipped"` line when the file name already has an entry.
- [x] @AC3 Empty lines are ignored: the test `@AC3 empty lines are ignored` uses an a.pdf line, `""`, `"   "` and a b.pdf line, and asserts `assert.equal(items.length, 2);`, `assert.equal(items[0]?.fileName, "a.pdf");` and `assert.equal(items[1]?.fileName, "b.pdf");`. It also asserts `assert.deepEqual(ItemLog.parse(""), []);`.
- [x] @AC4 An invalid JSON line is reported with its line number: the test `@AC4 an invalid JSON line ...` uses two valid lines followed by `not json` and asserts `assert.throws(() => ItemLog.parse(content), /line 3/);`. A second test covers `\r\n` line endings and an empty line 2 with `/invalid item log: line 3 is not JSON/`.
- [x] @AC5 A processed line replaces an earlier skipped line: the test `@AC5 ...` uses a skipped line followed by processed/pending_approval and asserts `assert.equal(items[0]?.status, "processed");` and `assert.equal(items[0]?.route, "pending_approval");` with length 1.
- [x] Task description, CLI items 1–3 (no scenario; the task says tsc checks these): `--dataset`/`--seed` validation exits with code 2 and the usage message. The pack is loaded through `new URL("../data/template-pack.json", import.meta.url)` unless `--no-pack` is given. `dataset.json` and the PDFs are written with `flag: "wx"`, and the summary line is printed. `--scale-eval` parses the dataset before `Harness.start`, `onItem` appends JSONL to `eval/items.jsonl` (the folder is created), and `ItemLog.parse` and `ScaleEvaluator` run after the pipeline. `report.md` and `report.json` are written and the report is printed. The pipeline calls `onItem` for every status, skipped included.

## Decisions
- [x] D1: Order of first appearance. Map insertion order is kept even when an entry is replaced, and the @AC1 test asserts `items[0]` is a.pdf and `items[1]` is b.pdf.
- [x] D2: Whitespace-only lines are skipped, a trailing `\r` is stripped, and line numbers are 1-based. The exact message is asserted by the second @AC4 test (with CRLF line endings and an empty line).
- [x] D3: A skipped line is kept when it comes first, and a later processed or failed line replaces it. @AC5 tests the processed case and `a failed line after a processed line replaces it` tests the failed case. @AC2 tests that a later skipped line never replaces anything.
- [x] D4: The `--dataset` branch returns before the provider environment checks and before `Harness.start`.
- [x] D5: The `/^\d+$/` check runs on both values. A missing value, or a value that starts with `--`, counts as missing: usage message on stderr and exit code 2.
- [x] D6: `dataset.json` is written first with `wx`, then the PDFs in dataset order with `wx`. Errors are not caught, so the CLI stops with a non-zero exit code.
- [x] D7: Entries are built with the keys `fileName`, `kind`, `group`, `truth`, `expected` in that order, written with `JSON.stringify(entries, null, 2)` and a trailing `\n`.
- [x] D8: `parseDataset` only checks for a JSON array and runs before `Harness.start`. Errors are not caught.
- [x] D9: The reports are written with plain `writeFile`, which overwrites them. `items.jsonl` is only ever appended to, and is created empty before the run, so a run with no items still produces a report.
- [x] D10: The existing per-item lines and summary are printed first, then the scale report. The scale branch does not change `process.exitCode`.

## Notes
- The TASK-027 decisions do not conflict with the earlier ones (TASK-028 and TASK-029).
- The constitution is followed: `ItemLog` and `parse` have `/** */` comments, there is no `any` and no `!`, and `node:test` tests exist for the new class.
