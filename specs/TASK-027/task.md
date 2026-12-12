# TASK-027: CLI for generated datasets and scale evaluation

## Description
Wire the dataset generator and the scale evaluator into the CLI, with results saved per invoice so a long run (1000
invoices, about two hours) can be interrupted and resumed.

Extend `src/cli.ts`:

1. `--dataset <count> --seed <number>`: generates the dataset with `InvoiceDatasetGenerator`, using the reviewed
   template pack (`TemplatePack.parse` of `data/template-pack.json`, resolved from the project folder of `src/cli.ts`)
   unless `--no-pack` is given, renders every invoice with
   `SampleInvoiceFactory.render` into `<rootDir>/incoming/<fileName>` (never overwriting a file), writes
   `<rootDir>/dataset.json` (the list of `DatasetEntry`: `fileName`, `kind`, `group`, `truth`, `expected`; never
   overwriting), prints `"Generated <count> invoices (seed <seed>, pack: <yes|no>)"` and exits. Missing or non-numeric values: exit code 2 with
   `"Use --dataset <count> --seed <number>"`.
2. `--scale-eval <path to dataset.json>`: before the run, reads and parses the dataset (an error stops the CLI before
   the harness starts). During the run, `onItem` appends each item as one JSON line to
   `<rootDir>/eval/items.jsonl` (folder created if missing). After the run it reads all lines of that file (the last
   line per file name wins, so a resumed run includes the items of earlier runs), evaluates them with `ScaleEvaluator`
   against the dataset, writes `<rootDir>/eval/report.md` (the `format` output) and `<rootDir>/eval/report.json`, and
   prints the report.
3. Resuming needs no extra code: the processed-invoice registry already skips files that were done; skipped items are
   appended too, but the last line per file name is the processed one only if it came later, so skipped items must
   not replace an earlier processed line: when reading `items.jsonl`, a `"skipped"` line never replaces an existing
   line for the same file name.

Put the parsing of `items.jsonl` (the last-line rule including the skipped exception) in a small exported class
`ItemLog` in `src/item-log.ts` with `static parse(content: string): ItemReport[]`, so it can be tested; the rest of the
CLI is not run by the tests (tsc checks it).

## Scope
Parallel processing and cost reporting are out of scope. Behaviour these rules do not state needs no extra decision,
code path or test.

## Acceptance Criteria
1. `ItemLog.parse` of three lines for `"a.pdf"` (processed), `"b.pdf"` (processed) and `"a.pdf"` (processed again with another route) returns two items, the `"a.pdf"` item with the later route.
2. `ItemLog.parse` of a processed line for `"a.pdf"` followed by a skipped line for `"a.pdf"` returns the processed item.
3. `ItemLog.parse` ignores empty lines, and an invalid JSON line makes it throw an error whose message contains the line number.
