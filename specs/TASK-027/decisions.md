# Decisions for TASK-027

D1: `ItemLog.parse` returns the items in the order in which each file name first appears in the log. A line that
replaces an earlier one takes that earlier line's place. Why: this keeps the order of the first run, and a resumed run
does not shuffle it.

D2: A line is "empty" if it is empty or holds only whitespace. A trailing `\r` (Windows line ending) is ignored.
Line numbers in errors are 1-based and count every line, empty lines included. The message is
`invalid item log: line <n> is not JSON`. Why: then the number matches what an editor shows for the file.

D3: A `"skipped"` line is kept when it is the first line for its file name. Any later non-skipped line (`processed` or
`failed`) replaces it. A later `"skipped"` line never replaces anything. Why: the task's exception is only about
skipped lines replacing an existing line.

D4: `--dataset` runs without any model settings (no `MODEL_PROVIDER`, `ANTHROPIC_*` or `OLLAMA_*` needed) and does not
start the harness, like `--samples`. Why: generating files needs no model.

D5: The `--dataset` and `--seed` values must be whole numbers written only with the digits 0-9 (no sign, no decimal
point). Anything else, or a missing value, gives exit code 2 and the usage message on stderr. Why: a count and a
mulberry32 seed are non-negative integers.

D6: `--dataset` writes `dataset.json` first, then the PDFs in dataset order. If `dataset.json` or a PDF already exists,
the CLI stops with that file-system error and a non-zero exit code. Files already written stay in place. Why: the task
forbids overwriting, and writing the dataset first means an existing dataset stops the run before any PDF is written.

D7: `dataset.json` is a JSON array of entries with the keys `fileName`, `kind`, `group`, `truth` and `expected`, in
that order. It is indented with 2 spaces and ends with a newline. Why: the file is meant to be read and diffed by
people.

D8: `--scale-eval` only checks that the dataset file is valid JSON holding an array. The entries are taken as
`--dataset` wrote them. A read or parse error stops the CLI with a non-zero exit code before the harness starts.
Why: the file is produced by `--dataset`, and the task's scope rules out further validation.

D9: `eval/report.md` and `eval/report.json` are overwritten on every `--scale-eval` run. `items.jsonl` is only ever
appended to. A run that logs no items still writes a report, with every dataset entry counted as not processed.
Why: the reports describe the latest evaluation of the whole log.

D10: With `--scale-eval`, the CLI still prints the per-item lines and the run summary as it does now, and then prints
the scale report. The exit code does not depend on the evaluation's results. Why: the task asks to print the report,
not to fail on it. Wrong automatic filings are reported in it.
