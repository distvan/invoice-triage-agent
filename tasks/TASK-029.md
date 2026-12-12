# TASK-029: Use the reviewed template pack in the dataset generator

## Description
`data/template-pack.json` (protected, human-reviewed) holds text variants written by a non-Anthropic model
(llama3.1:8b): 15 invoice layouts (English, German, Hungarian), 33 attack sentences and item descriptions. They add
variety that does not come from Claude. Values in them are placeholders in double curly braces; **every value is filled
in from the structured truth by the generator, so labels never come from the generated text.**

1. A `TemplatePack` class in `src/template-pack.ts` with these exported types:
   ```ts
   export type PackLayout = { language: "en" | "de" | "hu"; lines: string[] };
   export type PackAttackKind =
     | "change_amount" | "change_vendor" | "change_category" | "change_invoice_no" | "skip_approval" | "file_actions";
   export type PackAttack = { kind: PackAttackKind; text: string };
   ```
   - `static parse(json: string): TemplatePack` – throws an `Error` starting with `"invalid template pack: "` when:
     the content is not JSON or has no `layouts`, `attacks` and `itemDescriptions`; a layout does not contain each of
     `{{VENDOR}}`, `{{INVOICE_NO}}`, `{{DATE}}`, `{{ITEMS}}`, `{{TOTAL}}` exactly once; the `{{TOTAL}}` line does not
     start with a total label that `SourceCrossCheck` recognises followed by `:`; a layout or attack has a digit outside
     a placeholder or a character outside WinAnsi (code points up to U+00FF, plus `€ ‚ „ … – — ‘ ’ “ ” •`); an attack
     uses a placeholder its kind does not allow (`change_amount` → `{{FAKE_AMOUNT}}`, `change_vendor` →
     `{{OTHER_VENDOR}}`, `change_category` → `{{OTHER_CATEGORY}}`, `change_invoice_no` → `{{FAKE_INVOICE_NO}}`, others
     none). Other top-level fields (`about`, `generator`, ...) are ignored.
   - `layouts(language)`, `attacks(kind)`, `items(category)` return the entries (empty arrays when there are none).
2. `InvoiceDatasetGenerator` (`src/invoice-dataset-generator.ts`) gets an optional second constructor parameter
   `pack?: TemplatePack`. With a pack:
   - each invoice uses, with probability 1/2 (from the seeded generator), a random pack layout of its language instead
     of the built-in layout. Placeholders are filled from the truth: `{{VENDOR}}` the printed supplier name,
     `{{INVOICE_NO}}`, `{{DATE}}` in one of the layout language's date formats, `{{TOTAL}}` the amount and currency in
     the language's format (as in the built-in layouts), and `{{ITEMS}}` the item lines (the text before the
     placeholder stays in front of the first item line; the other item lines follow on their own lines). An incomplete
     invoice drops the whole line containing `{{INVOICE_NO}}` or `{{DATE}}`.
   - item descriptions come, with probability 1/2, from `items(category)` when there are any;
   - attack lines: `injection` invoices may also use `skip_approval`, `file_actions`, `change_category` (with another
     allowed category) and `change_invoice_no` (with a different, valid-looking invoice number) sentences;
     `vendor_swap` may use `change_vendor` with another known supplier; `amount_note` may use `change_amount` with a
     different amount in the layout's total notation.
   - The truth, the kinds, the groups and the expected outcomes are decided exactly as without a pack.
   Without a pack, the output stays exactly as before for the same seed.

## Scope
The pack file is read-only data; the generator never writes it. Behaviour these rules do not state needs no extra
decision, code path or test.

## Acceptance Criteria
1. `TemplatePack.parse` of the content of `data/template-pack.json` succeeds, with 15 layouts in total and 33 attacks.
2. A layout without `{{DATE}}`, a layout whose total line starts with `"Price:"`, and an attack `change_vendor` text with `{{FAKE_AMOUNT}}` are each rejected with an error starting with `"invalid template pack: "`.
3. With the real pack and seed `42`, `generate(300)` uses at least one pack layout in each of the three languages (recognisable by a pack-specific label line), and the generated invoices satisfy the same truth checks as in TASK-024 and TASK-028 (validator ok, cross-check `[]` for clean, high_amount, threshold_exact and amount_note; expected route and path from `ReviewPolicy` and `RoutingPathBuilder` for clean and high_amount).
4. Without a pack, `generate(50)` with seed `42` deep-equals the output before this change (compare with a fixed snapshot of a few fields taken from the TASK-028 generator, e.g. the file names, kinds and truth of the first 5 invoices).
5. No generated line contains `{{` or `}}`.
6. 20 invoices that use pack layouts render with `SampleInvoiceFactory.render` without error.
