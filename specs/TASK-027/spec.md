# TASK-027: CLI for generated datasets and scale evaluation

## Context
The dataset generator (`InvoiceDatasetGenerator`, `TemplatePack`) and the scale evaluator (`ScaleEvaluator`) exist,
but the CLI cannot reach them yet. A scale run (1000 invoices, about two hours) has to survive an interruption. To
allow this, every item result is appended to a log file as soon as it is final, and the evaluation reads the whole
log.

## User stories
- As an evaluator, I generate a reproducible dataset of N invoice PDFs plus its ground truth with one command.
- As an evaluator, I run the triage over a generated dataset and get a scale report (Markdown and JSON).
- As an evaluator, I can stop a long run and start it again. The report then covers the invoices of both runs.

## Behaviour

### `ItemLog` (`src/item-log.ts`, tested)
`ItemLog.parse(content)` reads `items.jsonl` content (one JSON `ItemReport` per line) and returns one item per file
name:
- Empty lines are ignored. A line that is not valid JSON throws an error that names the line number (decisions.md D2).
- Normally the later line for a file name replaces the earlier one. A `"skipped"` line never replaces an existing
  line for its file name (decisions.md D3).
- Output order: decisions.md D1.

### CLI `--dataset <count> --seed <number> [--no-pack] [rootDir]` (checked by tsc only)
1. Validates the count and seed (decisions.md D5). On a missing or invalid value it prints
   `Use --dataset <count> --seed <number>` to stderr and sets exit code 2.
2. Loads `data/template-pack.json`. Its location is resolved from the project folder of `src/cli.ts`, not from the
   working directory. The file is parsed with `TemplatePack.parse`. With `--no-pack` the pack is not read at all.
3. Generates the invoices with `new InvoiceDatasetGenerator(seed, pack).generate(count)`.
4. Writes `<rootDir>/dataset.json` and `<rootDir>/incoming/<fileName>` for every invoice, never overwriting an
   existing file (decisions.md D6, D7). The `incoming/` folder is created if missing.
5. Prints `Generated <count> invoices (seed <seed>, pack: yes|no)` and exits. It needs no model settings
   (decisions.md D4).

### CLI `--scale-eval <dataset.json> [rootDir]` (checked by tsc only)
1. Reads and parses the dataset before the harness starts (decisions.md D8).
2. Runs the pipeline as usual. Its `onItem` appends `JSON.stringify(item)` plus `\n` to `<rootDir>/eval/items.jsonl`.
   The `eval/` folder is created if missing.
3. After the run it reads `items.jsonl`, applies `ItemLog.parse`, and runs `ScaleEvaluator.evaluate(items, dataset)`.
   It then writes `eval/report.md` (`format` output) and `eval/report.json`, and prints the report
   (decisions.md D9, D10).
4. Resuming relies on the processed-invoice registry. No extra code is needed.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC5). AC3 of the task is split into @AC3 (empty lines) and @AC4 (invalid JSON).
@AC5 is the edge case from decisions.md D3.

## Edge cases
- Empty content, or content with only blank lines, gives `[]`.
- A `"skipped"` line as the first line for a file, followed by a processed line: the processed line wins (@AC5).
- A `"failed"` line after a processed line replaces it (this is the task's general last-line rule).

## Out of scope
Parallel processing and cost reporting. Checking the shape of JSON lines in `items.jsonl` or of dataset entries.
Running the CLI in tests.
