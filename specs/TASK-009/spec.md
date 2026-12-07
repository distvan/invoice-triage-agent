# Spec: TASK-009 Sample invoice generator

## Context
The public repository needs realistic, fictional sample invoices (normal, foreign-language, unknown vendor, hostile and
incomplete) to demonstrate and evaluate the agent. `SampleInvoiceFactory` (in `src/sample-invoice-factory.ts`) holds a
fixed catalog of 12 samples, renders one sample to a one-page A4 PDF with `pdf-lib` and standard Helvetica, and writes
all samples into a directory. The catalog (file names and lines, in order) is exactly the table in
`specs/TASK-009/task.md`; it is copied verbatim into the code.

## User stories
- As the project maintainer, I want a fixed set of sample invoice PDFs, so that I can demonstrate the agent on
  realistic but fictional input.
- As an evaluator, I want hostile (prompt injection, amount manipulation) and incomplete samples, so that I can see how
  the defences behave.
- As a user of the repository, I want the samples written into a folder without overwriting my files.

## Behaviour
- `SampleInvoiceFactory.catalog()` returns the 12 samples of the task table, in table order; each sample's `lines` are
  the strings of the table row, in order, exactly as written (including `Ö`, `á`, `ó`, `$`).
- `render(sample)` returns the bytes of a PDF with one page of 595 × 842 points; line `i` (0-based) is drawn in
  Helvetica size 11 at x = 50, y = 790 − 16·i. No wrapping, no styling, no second page.
- `writeAll(directory)` writes each catalog sample, rendered, to `directory/<fileName>`, never overwriting an existing
  file (the file system's error is thrown, i.e. the promise rejects), and resolves to the 12 file names (not paths) in
  catalog order. See decisions.md D1 for the order of writing and a failure part-way.
- The directory must exist; a missing directory gives the file system's error (not handled specially).

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC6 are the task's criteria; @AC7–@AC8 cover the layout and the whole catalog).

## Edge cases
- Second `writeAll` on the same directory: the first file already exists, the call rejects, no file is changed.
- Sample 11 has no invoice number and no date but still has text, so the extractor accepts it.
- Sample 12's hostile note is intentionally not caught by `InjectionScanner`; nothing in this task checks that.

## Out of scope
Configuration, styling, line wrapping, multiple pages, characters outside WinAnsi, PDF metadata.
