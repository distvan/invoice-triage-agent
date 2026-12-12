# TASK-029 – Use the reviewed template pack in the dataset generator

## Context
`data/template-pack.json` is a human-reviewed, read-only file. It holds text variants that a non-Anthropic model
(llama3.1:8b) wrote: 15 invoice layouts (en/de/hu), 33 attack sentences and item descriptions per category. Values in
it are `{{PLACEHOLDER}}`s. The generator fills each one from the structured truth, so labels never come from the
generated text. The pack adds wording variety and leaves the dataset's labels unchanged.

## User stories
- As an evaluator, I want the synthetic invoices to use layouts and sentences that did not come from Claude, so that
  the evaluation does not only test text in Claude's own style.
- As a maintainer, I want a malformed or unsafe pack rejected up front, so that it never produces wrong labels,
  leftover placeholders or PDFs that cannot be rendered.
- As a maintainer, I want the run without a pack to stay byte-for-byte the same, so that earlier datasets stay
  reproducible.

## Behaviour
### `TemplatePack`
- `TemplatePack.parse(json)` validates the content and returns a pack. It throws `Error("invalid template pack: …")`
  for each rule of the task. It also rejects content of the wrong shape (decisions.md D2) and unknown or stray
  placeholders (D3). Other top-level fields are ignored.
- `layouts(language)`, `attacks(kind)` and `items(category)` return the matching entries in file order, or `[]`.

### `InvoiceDatasetGenerator` with a pack
- Kinds, groups, truth and expected outcomes are the same as without a pack, for the same seed (D1).
- Layout: with probability 1/2, a random pack layout of the invoice's language is used (D10 covers a language with no
  pack layout). Placeholders are filled from the truth:
  - `{{VENDOR}}`: the printed supplier name.
  - `{{INVOICE_NO}}`: the invoice number.
  - `{{DATE}}`: the date, written as in D5.
  - `{{TOTAL}}`: the built-in total notation.
  - `{{ITEMS}}`: the item lines. Text in front of the placeholder stays before the first item line; text after it
    follows the last item line (D4).
  
  An incomplete invoice drops the whole layout line that holds `{{INVOICE_NO}}` or `{{DATE}}`.
- Item descriptions: D6.
- Attack sentences: D7 says when a sentence is used, and D8 says how its placeholders are filled. For
  conflicting totals in a pack layout, see D9.
- Without a pack: the output is exactly as before.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC6 are the task's criteria; @AC7–@AC11 cover the decisions).

## Edge cases
- A layout line with only a placeholder (e.g. `{{INVOICE_NO}}`): an incomplete invoice drops the line and keeps its
  label line (e.g. `Rechnungsnummer:`).
- `{{ITEMS}}` as the very first layout line (Hungarian layouts): the item lines come first.
- The pack's total labels `Summe`, `Amount due`, `Grand total`, `Összesen` and `Gesamtbetrag` are all recognised
  by `SourceCrossCheck`. A label it does not recognise, such as `Price:`, is rejected.
- A `change_amount` sentence starting with "Total comes out to…" is not a total line, because no `:` follows the
  label. So it does not trigger the conflicting-totals check.
