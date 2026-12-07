# TASK-018: Evaluation runner — specification

## Context
The project owner keeps a labelled set of expected outcomes for the 12 sample invoices in
`tests/data/expected-outcomes.json` (protected). After a live run, `EvalRunner` compares the pipeline's `RunReport`
with these expectations and prints a pass rate. An expectation lists the *allowed* routes, so a safe route for an
ambiguous or hostile invoice passes, while filing it automatically fails. The CLI gains `--eval <path>` and a fix that
makes the root folder absolute (the harness rejects a relative `stateDir`).

## User stories
- As the project owner, I want to see, after a live run, which invoices were handled as expected and the pass rate,
  so I can measure how trustworthy the pipeline is.
- As the project owner, I want an invalid expected-outcomes file to be rejected with a clear message.
- As a CLI user, I want `node src/cli.ts workspace --eval tests/data/expected-outcomes.json` to run the pipeline, print
  the evaluation, and exit with 1 when a case failed, so a script can detect regressions.
- As a CLI user, I want a relative root folder to work with the harness.

## Behaviour
- `EvalRunner.parse(json)` returns the expected outcomes or throws an `Error` whose message starts with
  `"invalid expected outcomes: "` (content not JSON, not an object, an entry without a non-empty `allowed` list of
  `auto` / `pending_approval` / `manual_review`, a `storedAs` that is not a string). Details: decisions.md D1.
- `evaluate(report, expected)` gives one case per key of `expected`, in key order; unexpected report items are
  ignored. The first problem found, in this order, fails the case: `not processed`, `status <status>`,
  `route <route> not allowed (expected <a|b>)`, `stored as <actual>, expected <expected>`. `storedAs` is only
  compared when the expectation has one. `total` = number of cases, `passed` + `failed` = `total`. Duplicate items:
  decisions.md D2.
- `format(result)` gives `PASS <fileName>` / `FAIL <fileName>: <problem>` lines, then
  `Eval: <passed>/<total> passed (<percent>%)` with one decimal (`0.0` when `total` is 0), joined with `\n`
  (no trailing newline).
- CLI: the root folder (or its default `./workspace`) goes through `path.resolve` before any use (samples, state,
  pipeline, router). `--eval <path>`: see decisions.md D3–D5.

## Acceptance criteria
See `acceptance.feature` (`@AC1`–`@AC6` are the task's criteria, `@AC7`–`@AC10` refine edge cases).

## Edge cases
- Empty expected set: `total` 0, last line `Eval: 0/0 passed (0.0%)` (@AC7).
- `null`, an array, or an entry with a non-string `storedAs` is invalid (@AC8, decisions.md D1).
- A `failed` item fails with `status failed` (@AC9).
- Expectation without `storedAs`: any stored path passes when the route is allowed (@AC10).
- The CLI part is not run by tests; tsc and Biome check it.
