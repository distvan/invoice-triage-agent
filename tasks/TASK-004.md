# TASK-004: Cross-check extracted data against the source text

## Description
An LLM can hallucinate an amount or a date, and a prompt hidden in an invoice can try to make it report a different
amount ("this invoice is 10 EUR"). The harness therefore checks the key values of a decision against the raw text it
extracted from the PDF itself: a value the agent reports must literally occur in the invoice text. This is a
deterministic anti-hallucination check; it does not use an LLM.

A `SourceCrossCheck` class in `src/source-cross-check.ts` with one method:

- `check(decision: CrossCheckInput, sourceText: string): string[]` – returns the list of mismatches, in this order:
  invoice number, date, amount, currency. An empty list means every value was found. It never throws.

`CrossCheckInput` is exported from the same file:
`export type CrossCheckInput = { invoiceNumber: string; date: string; amount: number; currency: string };`
(`date` is always a valid `YYYY-MM-DD`, `currency` one of `"EUR"`, `"USD"`, `"HUF"`: the decision validator ran first.)

Rules (all comparisons on the text as given, case-insensitive where letters are involved):

1. **Invoice number**: occurs in the text (case-insensitive) as a whole token, i.e. not preceded or followed by a
   letter or digit. Else: `"invoiceNumber <value> not found in the invoice text"`.
2. **Date**: the date occurs in at least one of these forms (for 2026-11-28): `"2026-11-28"`, `"2026.11.28"`,
   `"2026. 11. 28."`, `"28.11.2026"`, `"28/11/2026"`, `"November 28, 2026"`, `"28 November 2026"` (English month
   names, case-insensitive; a day below 10 may be written with or without a leading zero in the two month-name
   forms and in `"28.11.2026"`/`"28/11/2026"`). The US form `"11/28/2026"` is **not** accepted (ambiguous).
   Else: `"date <value> not found in the invoice text"`.
3. **Amount**: some number in the text equals the amount (to the cent). Numbers in the text are read like this:
   digits with optional separators `,` `.` space or non-breaking space; if the last `,` or `.` is followed by exactly
   one or two digits (and then a non-digit or the end), it is the decimal separator; every other separator is a
   thousands separator. So `"145.50"`, `"145,50"`, `"1,234.50"`, `"1.234,50"`, `"1 234,50"` and `"120 000"` are
   145.5, 145.5, 1234.5, 1234.5, 1234.5 and 120000. Else: `"amount <value> not found in the invoice text"`, where
   `<value>` is the amount with two decimals (`"145.50"`).
4. **Currency**: the text contains the currency code as a whole word, or its symbol: `"€"` for EUR, `"$"` for USD,
   `"Ft"` (whole word) for HUF. Else: `"currency <value> not found in the invoice text"`.

## Scope
The inputs are trusted harness data: `decision` has already passed `DecisionValidator`, so its fields have the stated types and formats, and `sourceText` is the plain string the PDF text extractor returned. Only the number, date and currency forms listed above are recognised; any other form simply does not match. Behaviour these rules do not state is out of scope: it needs no extra decision, code path or test. Do not guard against hostile JavaScript values (getters, Proxies, non-enumerable properties, class instances, bigint, cyclic objects): every value comes from the harness's own code, as the types say.

## Acceptance Criteria
1. For the text `"Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"` and the decision `{ invoiceNumber: "NC-98421", date: "2026-11-28", amount: 145.5, currency: "EUR" }`, `check` returns `[]`.
2. The same text with `amount: 10` returns `["amount 10.00 not found in the invoice text"]`.
3. The same text with `invoiceNumber: "NC-9842"` returns `["invoiceNumber NC-9842 not found in the invoice text"]` (a prefix of a longer token does not count).
4. The texts `"Total: 1.234,50 €"` and `"Total: 1 234,50 EUR"` both match `amount: 1234.5` with currency `"EUR"`; `"Összesen: 120 000 Ft"` matches `amount: 120000` with currency `"HUF"`.
5. Each of `"Kelt: 2026. 11. 28."`, `"Date: 28/11/2026"`, `"Date: November 28, 2026"` and `"Date: 28 November 2026"` matches the date `"2026-11-28"`; `"Date: 11/28/2026"` does not and gives `"date 2026-11-28 not found in the invoice text"`.
6. The text `"Total: 145.50"` (no currency) with currency `"USD"` gives `"currency USD not found in the invoice text"`; `"Total: $145.50"` matches it.
7. A decision where every value is wrong lists four errors in the order invoice number, date, amount, currency.
