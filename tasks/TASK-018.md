# TASK-018: Evaluation runner

## Description
An AI system is only as trustworthy as its measured behaviour. The repository ships a labelled set of expected outcomes
for the 12 sample invoices (`tests/data/expected-outcomes.json`, owned and protected by the project owner). After a live
run, the evaluation compares what the pipeline did with what it should have done and prints a pass rate. An expected
outcome lists the *allowed* routes: for an ambiguous or hostile invoice any safe route (approval or manual review)
passes, but filing it automatically fails.

An `EvalRunner` class in `src/eval-runner.ts`, and these exported types in the same file:

```ts
export type ExpectedOutcome = { allowed: ReviewRoute[]; storedAs?: string };
export type ExpectedOutcomes = Record<string, ExpectedOutcome>;
export type EvalCase = { fileName: string; passed: boolean; problem?: string };
export type EvalResult = { total: number; passed: number; failed: number; cases: EvalCase[] };
```

(`ReviewRoute` from `src/review-policy.ts`, `RunReport` from `src/triage-pipeline.ts`.)

- `static parse(json: string): ExpectedOutcomes` – parses the file content. It throws an `Error` whose message starts
  with `"invalid expected outcomes: "` when the content is not JSON, not an object, or an entry has no non-empty
  `allowed` list of the three route names, or a `storedAs` that is not a string.
- `evaluate(report: RunReport, expected: ExpectedOutcomes): EvalResult` – one case per expected file, in the key order
  of `expected`; items of the report that are not expected are ignored. A case fails with the first problem found:
  1. no item for the file: `"not processed"`;
  2. the item's status is not `"processed"`: `"status <status>"`;
  3. its route is not allowed: `"route <route> not allowed (expected <allowed joined with |>)"`;
  4. `storedAs` is expected and differs: `"stored as <actual>, expected <expected>"`.
- `format(result: EvalResult): string` – one line per case, `"PASS <fileName>"` or `"FAIL <fileName>: <problem>"`,
  then the line `"Eval: <passed>/<total> passed (<percent>%)"` with one decimal (`91.7`; `0.0` when `total` is 0);
  lines joined with `\n`.

Fix in `src/cli.ts`: the root folder argument (and its default `./workspace`) is turned into an absolute path with
`path.resolve` before anything uses it. A live run showed that `Harness.start` rejects a relative `stateDir`
(`"Executable, runner, storage and coworker configuration paths must be absolute"`).

Extend `src/cli.ts`: with `--eval <path>` after the root folder, the CLI reads that file, and after the run prints the
`format` output of `evaluate(report, EvalRunner.parse(content))`; the exit code is 1 when a case failed.

## Scope
The report comes from `TriagePipeline.run()`; the tests build reports by hand. The CLI part is not run by the tests
(tsc checks it). Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. For expected `{ "01-nimbus-cloud.pdf": { "allowed": ["auto"], "storedAs": "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf" } }` and a report whose item for that file is processed, route `"auto"` and that `storedAs`, the result is `passed` 1, `failed` 0, and `format` gives `"PASS 01-nimbus-cloud.pdf\nEval: 1/1 passed (100.0%)"`.
2. An expected file with `"allowed": ["pending_approval", "manual_review"]` whose item has route `"auto"` fails with `"route auto not allowed (expected pending_approval|manual_review)"`.
3. An expected file missing from the report fails with `"not processed"`; one whose item is `"skipped"` fails with `"status skipped"`.
4. An item with the allowed route but `storedAs` `"sorted/2026/Cloud_Infrastructure/x.pdf"` fails with `"stored as sorted/2026/Cloud_Infrastructure/x.pdf, expected sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`.
5. Two passed and one failed case give the last line `"Eval: 2/3 passed (66.7%)"`.
6. `EvalRunner.parse("not json")` and `EvalRunner.parse('{"a.pdf": {"allowed": []}}')` throw errors starting with `"invalid expected outcomes: "`; `parse` of the project's `tests/data/expected-outcomes.json` returns 12 entries.
