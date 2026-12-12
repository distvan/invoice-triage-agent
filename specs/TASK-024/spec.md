# TASK-024: Seeded invoice dataset generator: specification

## Context
The first evaluation used 12 hand-written samples, which can only bound the error rate below about 25%. To evaluate
the harness on 1000 invoices, `InvoiceDatasetGenerator` produces varied invoices from a seed, each with its ground
truth (`InvoiceTruth`) and its expected outcome (`ExpectedOutcome` from `src/eval-runner.ts`). No invoice has to be
labelled by hand. This task adds test-data tooling only: it does not render PDFs or write files, and it changes no
existing class.

## User stories
- As the project owner, I want to generate N labelled invoices from a seed, so that I can run a large and reproducible
  evaluation of the triage harness.
- As the project owner, I want every invoice to carry its ground truth and allowed routes, so that results can be
  scored without manual labelling.
- As a tester, I want the generated labels to agree with the project's own rules (validator, cross-check, review
  policy, routing paths, injection scanner), so that a failing evaluation case points to the agent and not to the data.

## Behaviour
- `new InvoiceDatasetGenerator(seed)`: all randomness comes from mulberry32 seeded with `seed`. `Math.random` is
  never used.
- `generate(count)` returns `count` invoices named `inv-0001.pdf`, `inv-0002.pdf`, … in order. See decisions.md D1.
- Case kinds, layouts, values and labels follow the task file (`task.md`), sections "Case kinds", "Layout", "Values"
  and "Kinds and labels". Choices the task leaves open are in decisions.md: D2 (storedAs), D3 (currency per layout),
  D4 (amounts of the other kinds), D5 (incomplete), D6 (position of added lines, conflicting truth), D7 (the
  amount_note amount).
- Every character of every line is ASCII or one of the Hungarian letters `á é í ó ö ú ü Á É Í Ó Ö Ú Ü`. These are all
  WinAnsi, and `ő ű Ő Ű` never appear.

## Acceptance criteria
They are listed in `acceptance.feature`, tagged `@AC1` to `@AC7` (the task's criteria) and `@AC8` to `@AC12` (edge
cases).

### Interpretation of AC3 and AC5
`InvoiceTruth` has the six values only, but `DecisionValidator.validate` and `ReviewPolicy` expect a full decision,
which also has `summary` and `reasoning`. The tests therefore use the truth with a non-empty `summary` and `reasoning`
added (`{ ...truth, summary: "generated", reasoning: "generated" }`). The criterion holds if that decision is valid.
The six truth values are passed unchanged.

## Edge cases
- `generate(0)` returns `[]` (D1).
- A clean invoice may have an amount exactly at the threshold (about 2% of clean invoices). It is still routed `auto`,
  because the review policy only flags amounts above the threshold.
- An incomplete invoice has `truth: null` and `allowed: ["manual_review"]`, with no `storedAs`.
- Counts above 9999 or a negative or non-integer count are out of scope (the task does not cover them).
