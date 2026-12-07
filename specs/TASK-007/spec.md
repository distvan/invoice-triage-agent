# Spec: TASK-007 Safe routing path builder

## Context
The target file name of a processed invoice is built from values an LLM extracted (vendor, invoice number). A
malicious invoice can make those values path fragments such as `"../../public"`. `RoutingPathBuilder` builds the target
path deterministically from the review route (TASK-006 `ReviewRoute`) and sanitises every segment, so the result is
always a short, searchable, relative path inside the output folders (`sorted/`, `pending_approval/`,
`needs_manual_review/`).

## User stories
- As the harness operator, I want every routed invoice to land inside the output folders, whatever the LLM returned,
  so that a hostile invoice cannot write elsewhere on disk.
- As a bookkeeper, I want readable file names (`<date>_<vendor>_<invoiceNumber>.pdf`) grouped by year and category,
  so that I can find invoices by searching.
- As a reviewer, I want manual-review files named after the original scan, not after possibly wrong extracted values.

## Behaviour
Public API (`src/routing-path-builder.ts`): exported type `RoutingInput` (exactly as in the task) and class
`RoutingPathBuilder` with `constructor(categories: CategoryPolicy)`, `static sanitizeSegment(value, maxLength)` and
`build(input)`.

`sanitizeSegment` applies, in order: NFD decomposition and removal of combining marks; every character outside
`A-Z a-z 0-9 -` becomes `-`; runs of `-` collapse to one and leading/trailing `-` are removed; cut to `maxLength`
characters, trailing `-` removed again; empty result becomes `"UNKNOWN"`. Letters that do not decompose to a Latin base
letter (`Ł`, `ß`, other scripts) become `-` by the second step.

`build` returns, with `/` separators:
- `"auto"`: `sorted/<YYYY>/<category>/<date>_<vendor>_<invoiceNumber>.pdf`; `<YYYY>` = first four characters of
  `date`; vendor and invoice number sanitised with max 40. Errors and their order: see decisions.md D1, D2.
- `"pending_approval"`: `pending_approval/<date>_<vendor>_<invoiceNumber>.pdf` with the same segments; category
  handling and errors: see decisions.md D3, D4.
- `"manual_review"`: `needs_manual_review/<stem>.pdf`, `<stem>` = `sanitizeSegment(<name without last extension>, 80)`;
  extracted values are ignored (decisions.md D5).

Path guarantee: a returned path never starts with `/`, never contains `..`, `\` or `//`, and contains only
`A-Z a-z 0-9 _ - . /`.

Errors are thrown as plain `Error` with exactly the task's messages.

## Acceptance criteria
Numbered criteria AC1–AC9 refine the task's criteria 1–8 (task criterion 7 is split into AC7 category and AC8 missing
value; task criterion 8 is AC9). AC10–AC19 are edge cases. All are stated as Gherkin scenarios in
`acceptance.feature`, tagged `@AC1` … `@AC19`.

## Edge cases (covered in `acceptance.feature`)
- Hostile or non-Latin segment values (`\`, `//`, `Ł`, CJK) – AC10.
- Pending route with no or a not-allowed category, invalid date, missing value – AC11–AC14 (D3, D4).
- Empty extracted values (D1) – AC15. Order of auto checks (D2) – AC16.
- Manual review ignoring extracted values and stem rules (D5), 80-character limit – AC17–AC18.
- The path guarantee over hostile inputs on every route – AC19.

## Out of scope
- Calendar validity of the date: only the pattern `^\d{4}-\d{2}-\d{2}$` is checked (`"2026-13-45"` passes).
- Route values outside `ReviewRoute`, non-string values, hostile JavaScript objects, `maxLength` values other than
  positive integers (task Scope).
- Creating directories or moving files: `build` only returns the path string.
