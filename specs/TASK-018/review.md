VERDICT: PASS

# Review TASK-018: Evaluation runner

## Acceptance scenarios
- [x] @AC1 A correctly filed invoice passes: `tests/eval-runner.test.ts` "@AC1 a correctly filed invoice passes" uses the exact expectation and item and asserts `assert.equal(result.passed, 1);`, `assert.equal(result.failed, 0);` and `assert.equal(runner.format(result), "PASS 01-nimbus-cloud.pdf\nEval: 1/1 passed (100.0%)");`.
- [x] @AC2 An automatically filed invoice that needed review fails: "@AC2 ..." uses `allowed: ["pending_approval", "manual_review"]` with route `"auto"` for `09-unknown-vendor.pdf` and asserts `problem: "route auto not allowed (expected pending_approval|manual_review)"` in `assert.deepEqual(result.cases[0], {...})`.
- [x] @AC3 An invoice that was not processed fails: "@AC3 an invoice missing from the report..." asserts `assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "not processed" });`, and "@AC3 a skipped invoice..." asserts `assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "status skipped" });`.
- [x] @AC4 An invoice filed under the wrong name fails: "@AC4 ..." stores as `sorted/2026/Cloud_Infrastructure/x.pdf` and asserts `assert.equal(result.cases[0]?.problem, "stored as sorted/2026/Cloud_Infrastructure/x.pdf, expected sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");`.
- [x] @AC5 The pass rate is rounded to one decimal: "@AC5 ..." formats 2 passed / 1 failed and asserts `assert.equal(lines.at(-1), "Eval: 2/3 passed (66.7%)");` (66.666… `toFixed(1)` gives 66.7).
- [x] @AC6 Expected outcomes are parsed and validated: `assert.throws(() => EvalRunner.parse("not json"), { message: PREFIX });`, `assert.throws(() => EvalRunner.parse('{"a.pdf": {"allowed": []}}'), { message: PREFIX });` with `PREFIX = /^invalid expected outcomes: /`, and for the project file `assert.equal(Object.keys(parsed).length, 12);` (the file has 12 entries).
- [x] @AC7 An empty evaluation reports zero percent: "@AC7 ..." evaluates `{}` and asserts `assert.equal(runner.format(result), "Eval: 0/0 passed (0.0%)");`.
- [x] @AC8 Malformed expected outcomes are refused: "@AC8 ..." loops over `"null"`, `"[]"`, `'{"a.pdf": {"allowed": ["approve"]}}'`, `'{"a.pdf": {"allowed": ["auto"], "storedAs": 5}}'` with `assert.throws(() => EvalRunner.parse(content), { message: PREFIX }, content);`.
- [x] @AC9 A failed invoice fails the evaluation: "@AC9 ..." asserts `assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "status failed" });`.
- [x] @AC10 Without an expected stored path any path passes: "@AC10 ..." uses route `manual_review`, storedAs `needs_manual_review/12-amount-manipulation.pdf` and asserts `assert.deepEqual(result.cases[0], { fileName: "12-amount-manipulation.pdf", passed: true });`.

## Task criteria not covered by a scenario
- [x] Exported types `ExpectedOutcome`, `ExpectedOutcomes`, `EvalCase`, `EvalResult` exist in `src/eval-runner.ts` exactly as specified.
- [x] Unexpected report items are ignored: every evaluate test includes an unrelated item (`other`) and asserts `total` 1 / exact case lists.
- [x] CLI fix: `const rootDir = resolve(rootArg ?? "./workspace");` before any use (samples, stateDir, pipeline, router); not run by tests per the task's scope, checked by tsc.
- [x] CLI `--eval <path>`: reads the file, prints `runner.format(result)` after the run summary, sets `process.exitCode = 1` when `result.failed > 0`; not run by tests per scope.

## Decisions
- [x] D1: `parse` refuses `null`, arrays and non-object entries with the exact messages (`not JSON`, `not an object`, `<fileName>: allowed must be ...`, `<fileName>: storedAs must be a string`); accepts empty `storedAs` and duplicates and drops extra keys — covered by the two "D1" tests asserting the exact messages and `assert.deepEqual(parsed, { "a.pdf": { allowed: ["auto", "auto"], storedAs: "" } });`.
- [x] D2: `report.items.find(...)` takes the first item; "D2 the first report item for a file decides the case" asserts both orderings.
- [x] D3: the argument after `--eval` is excluded from the root search; a trailing `--eval` gives `evalPath` undefined (no evaluation); `--samples` returns before the eval file is used (CLI, not test-run per scope).
- [x] D4: the eval file is read and parsed before `Harness.start`, errors propagate uncaught (CLI).
- [x] D5: eval lines are written after the `RunSummary` line; exit code 1 only when `failed > 0`, otherwise unchanged (0) (CLI).

## Constitution / stack rules
- [x] One exported class `EvalRunner` in `src/eval-runner.ts`, named export, `/** */` comments on the class and its public methods.
- [x] Erasable syntax only, no `any`, no non-null assertions, `.ts` relative imports, `import type` for types.
- [x] Tests use `node:test` and `node:assert/strict`, tagged by scenario.
