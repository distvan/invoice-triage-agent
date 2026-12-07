# Decisions for TASK-018

D1: `parse` also refuses JSON `null`, an array, and an entry that is not an object, each with the
`"invalid expected outcomes: "` prefix. After the prefix the message says what is wrong: `not JSON`, `not an object`,
`<fileName>: allowed must be a non-empty list of auto, pending_approval, manual_review` or
`<fileName>: storedAs must be a string`. An empty-string `storedAs` and duplicate routes in `allowed` are accepted.
Keys other than `allowed` and `storedAs` in an entry are ignored and do not appear in the result. Why: an array or
`null` is not a map of file names, and naming the faulty entry helps the project owner fix the file.

D2: If the report has more than one item for an expected file, the first one is evaluated. Why: the pipeline produces
one item per file, and using the first is the simplest rule that stays deterministic.

D3: In the CLI the argument right after `--eval` is the evaluation file and never counts as `<rootDir>`; `<rootDir>` is
the first other argument that does not start with `--` (default `./workspace`). `--eval` as the last argument, with no
path after it, means no evaluation. With `--samples`, `--eval` is ignored. Why: the task places the path right after
the flag, and the earlier argument rule (TASK-016 D4) must still pick the root folder.

D4: The CLI reads and parses the `--eval` file before the harness starts. If it cannot be read or `parse` throws, the
error propagates, the process ends with a non-zero code and no invoice is processed. Why: a live run costs model
calls, and a bad evaluation file should not waste one.

D5: The evaluation lines are printed after the run summary line. The exit code is 1 when at least one case failed and
0 otherwise (also when the expected file lists no cases). Why: the task asks for exit code 1 only when a case failed.
