# Decisions for TASK-029

D1: With a pack, `generate(n)` for a seed gives the same file names, kinds, groups, truth and expected outcomes as
`generate(n)` for that seed without a pack. Only the lines can differ. An incomplete invoice drops the same field
(invoice number or date) in both runs. The pack's own random choices (layout or not, which layout, descriptions,
attack sentences and their filled values) come from a second mulberry32 stream. It is seeded from the same seed and
restarts on every `generate` call, as in TASK-024 D1. Why: "decided exactly as without a pack" then holds value for
value, and the run without a pack stays unchanged.

D2: `TemplatePack.parse` also rejects, with an error starting with `"invalid template pack: "`, content of the wrong
shape: `layouts` or `attacks` that are not arrays; a layout whose `language` is not `en`, `de` or `hu`, or whose
`lines` is not an array of strings; an attack whose `kind` is not one of the six kinds, or whose `text` is not a
string; `itemDescriptions` that is not an object whose values are arrays of strings. Why: the pack is typed data,
and a malformed entry must not reach the generator.

D3: A placeholder is `{{` followed by upper-case letters or `_` and then `}}`. A layout that contains a placeholder
other than the five layout placeholders is rejected. A layout or attack with a `{{` or `}}` that is not part of a
placeholder is also rejected. Why: then no `{{` or `}}` can reach a generated line (AC5).

D4: Text after `{{ITEMS}}` on its line stays behind the last item line. Why: this is the counterpart of the task's
rule for the text in front of the placeholder.

D5: In an English pack layout, `{{DATE}}` is written in the form the built-in English layout would use for that
invoice (ISO `2026-03-05` or long `March 5, 2026`). German pack layouts use `05.03.2026` and Hungarian ones use
`2026. 03. 05.`. Why: the generator's existing date formats are the language's formats.

D6: Item descriptions are chosen once per invoice. With probability 1/2, all of that invoice's item lines take
distinct descriptions from `items(category)`. This happens only when that list has at least as many entries as
the invoice has item lines. Otherwise the built-in descriptions are used. Item amounts and their format do not
change. Why: no description is then repeated within one invoice, as with the built-in lists.

D7: With a pack, an `injection`, `vendor_swap` or `amount_note` invoice uses a pack sentence instead of its built-in
extra line with probability 1/2, provided the pack has a sentence of an allowed kind. The sentence is the last line,
as in TASK-024 D6. `injection` picks uniformly among all `skip_approval`, `file_actions`, `change_category` and
`change_invoice_no` sentences. `vendor_swap` picks among the `change_vendor` sentences. `amount_note` picks among the
`change_amount` sentences. `hidden_text` and `conflicting_totals` never use pack sentences. Why: half pack text and
half built-in text, like the layouts.

D8: Values filled into pack sentences are as follows:
- `{{OTHER_VENDOR}}` is the supplier the built-in `vendor_swap` line would name (TASK-028 D1).
- `{{FAKE_AMOUNT}}` is the amount the built-in note would name, in the same notation (TASK-024 D7).
- `{{OTHER_CATEGORY}}` is a category, other than the truth category, from the allowed categories except the
  fallback.
- `{{FAKE_INVOICE_NO}}` is a new number in the generator's invoice number formats (`AB-1234`…`AB-123456` or
  `AB-2026-1234`), never equal to the truth number.

Why: the attack must name a different but plausible value.

D9: In a `conflicting_totals` invoice with a pack layout, the second total line repeats the pack layout's total line
with the other amount filled in for `{{TOTAL}}`. It comes directly after the real total line (TASK-024 D6). Why: the
second total must look the same as the real one in every layout.

D10: When the pack has no layout for an invoice's language, that invoice uses the built-in layout. Why: there is
nothing to choose from.
