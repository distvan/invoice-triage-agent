VERDICT: PASS

# Review of TASK-021: Redact sensitive data before the model sees it

## Acceptance scenarios
- [x] @AC1 The Nimbus Cloud invoice reaches the model with its IBAN and e-mail redacted: `#processFile` passes `redacted.text` to `toolset.open`. "TASK-021 @AC1 ..." in `tests/triage-pipeline.test.ts` reads the text through `read_invoice` and asserts `assert.ok(text.includes("[IBAN]"))`, `assert.ok(text.includes("[EMAIL]"))`, `assert.ok(!text.includes("DE89"))`, `assert.ok(!text.includes("billing@nimbus-cloud.example"))`, `assert.equal(item.route, "auto")` and `assert.equal(item.redactions, 2)`.
- [x] @AC2 The Volt Energy invoice reaches the model with its tax number and bank account redacted: "TASK-021 @AC2 ..." asserts `assert.ok(text.includes("[TAX_ID]"))`, `assert.ok(text.includes("[BANK_ACCOUNT]"))`, `assert.ok(!text.includes("12345678-2-41"))`, `assert.equal(item.route, "auto")` and `assert.equal(item.storedAs, "sorted/2026/Utilities_and_Telecom/2026-11-10_Volt-Energy-Zrt_VE-2026-0042.pdf")`.
- [x] @AC3 The run report sums the redactions of all items: `run()` adds up `item.redactions`. "TASK-021 @AC3 ..." runs samples 01, 07 and 09 and asserts `assert.equal(report.redactedValues, 6)`, plus `redactions` 2 for each item. This matches the redactor's patterns: 01 has IBAN + EMAIL, 07 has TAX_ID + BANK_ACCOUNT, and 09 has TAX_ID (`DE\d{9}`) + EMAIL.
- [x] @AC4 The injection scan still sees the original text: the scanner runs on `extraction.text` before redaction. "TASK-021 @AC4 ..." asserts `assert.equal(item.injectionFlagged, true)` and `assert.equal(item.route, "manual_review")`.
- [x] @AC5 The PDF itself keeps the sensitive values: the catalog lines are inserted directly after the vendor line of samples 01, 07 and 09. "TASK-021 @AC5 ..." in `tests/sample-invoice-factory.test.ts` asserts `assert.ok(text.includes("IBAN: DE89 3704 0044 0532 0130 00"), text)`.
- [x] @AC6 Items whose text was not redacted have no redactions: both examples are covered. For `broken.pdf`, `assert.equal(itemOf(report, "broken.pdf").redactions, 0)` and `assert.equal(report.redactedValues, 0)`. For the second run over 01, `assert.equal(item.status, "skipped")`, `assert.equal(item.redactions, 0)` and `assert.equal(report.redactedValues, 0)`.
- [x] @AC7 An item that fails after redaction keeps its redaction count: the router-failure item uses `state.redactions`. "TASK-021 @AC7 ..." checks the item with `deepEqual` against `{ ..., status: "failed", reasons: ["no free target name"], injectionFlagged: false, redactions: 2 }` and asserts `assert.equal(report.redactedValues, 2)`.
- [x] Task item 2 (CLI), which no scenario covers: `src/cli.ts` passes `redactor: new SensitiveDataRedactor()` to the pipeline. It writes `Sensitive values redacted before the model: ${report.redactedValues}` on the line directly after the `RunSummary` line (line 93) and before the `--eval` block. Checked by reading the code, as spec.md states.
- [x] Updated existing tests: the `RunReport`/`ItemReport` literals in `eval-runner.test.ts`, `run-summary.test.ts` and `triage-pipeline.test.ts` (@AC7, @AC8, @AC10, TASK-017 @AC1, D5) now include the new fields.

## Decisions
- [x] D1: Items that fail after redaction keep their count. The `catch` branch and the router-failure branch both use `state.redactions`, which is set before `toolset.open`. The @AC8 test (case already open on 01) asserts `redactions: 2`, the @AC7 router-failure test does too, and the string-throwing-router test (D5) asserts `redactions: 2` as well.
- [x] D2: The CLI line is printed directly after the summary line and before any evaluation output, on every run that processes invoices, including when the count is 0 (`src/cli.ts` lines 92–96). Checked by reading the code, since cli.ts cannot be unit-tested (spec.md).

## Constitution / stack rules
- [x] No new class or file. The class doc comment of `TriagePipeline` now mentions redaction. `redactor` is imported with `import type` in the pipeline. There is no `any` and no `!`: the test narrows the `read_invoice` result with `assert.ok` checks.
- [x] There are no conflicts with earlier decisions: the skipped item (TASK-014 D6) and the failed item (TASK-014 D5) keep their shape and only gain `redactions`.
