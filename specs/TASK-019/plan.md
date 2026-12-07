# Plan for TASK-019

## Files
- Modify `src/source-cross-check.ts` (class `SourceCrossCheck`, exported type `CrossCheckInput`; both unchanged in
  shape). Only rule 3 changes.
- Modify `tests/source-cross-check.test.ts`: rewrite three TASK-004 cases, add TASK-019 tests.
- Nothing else. No new files, no new dependencies. Other tests (toolset, provider, pipeline, sample factory) already
  use texts or sample PDFs with a `Total:` / `Összesen:` line, so they keep passing; the Coder runs the whole suite
  to confirm.

## Changes in `src/source-cross-check.ts`
1. Keep `textAmountsInCents(text)` unchanged (it is the "existing number rules", TASK-004 D5).
2. Add a module constant (not exported):
   ```ts
   const TOTAL_LABEL =
     /^\s*(?:Total|Grand total|Amount due|Összesen|Fizetendő|Gesamt|Gesamtbetrag|Summe|Rechnungsbetrag)\s*:/iu;
   ```
   Labels are written exactly as listed (one ordinary space in `Grand total` / `Amount due`). Do NOT anchor with `$`
   and do not capture with `(.*)`: a line may end in `\r`; the rest is `line.slice(match[0].length)`.
   Backtracking handles `Gesamt` vs `Gesamtbetrag`; `Totalbetrag:` / `Subtotal:` do not match because the label must
   be followed by optional whitespace and `:` and preceded only by whitespace from the line start.
3. Add `function totalLineAmounts(text: string): number[][]`: for each `line` of `text.split("\n")`, if
   `TOTAL_LABEL.exec(line)` matches, push `textAmountsInCents(line.slice(match[0].length))`. Returns one array of cents
   per total line, in text order (an array may be empty).
4. Replace `hasAmount` with `function amountMismatch(amount: number, text: string): string | undefined`:
   - `const lines = totalLineAmounts(text)`;
   - `const firsts = lines.map((a) => a[0]).filter((n): n is number => n !== undefined)` (typed narrowing, no `!`);
   - if `new Set(firsts).size > 1` → return `"invoice has conflicting total lines"`;
   - `const cents = Math.round(amount * 100)`; if some line array `includes(cents)` → return `undefined`;
   - else return `` `amount ${amount.toFixed(2)} not found in the invoice text` ``.
5. In `check`, replace the amount block with:
   ```ts
   const amountMessage = amountMismatch(decision.amount, sourceText);
   if (amountMessage !== undefined) { mismatches.push(amountMessage); }
   ```
   keeping its position between the date and the currency checks.
6. Update comments: the rule-3 helper docs describe the total-line rule; the `check` docblock says the amount is
   looked up on the total lines and that conflicting total lines give `"invoice has conflicting total lines"` in
   place of the amount message. `check` still never throws and does not modify its inputs.

Coding rules: strict types, no `any`, no `!`, `noUncheckedIndexedAccess` (`a[0]` is `number | undefined`).

## Changes in `tests/source-cross-check.test.ts`
Existing TASK-004 tests keep their names (`@AC1`…`@AC18` of TASK-004). Rewrite only the cases whose text has the
amount outside a total line, so they keep testing the number reading rules:
- `@AC14`: `"Paid 145.50 2026-11-28 EUR"` → `"Total: 145.50 2026-11-28 EUR"` (decimal ends a number).
- `@AC15`: `"Date: 28.11.2026"` → `"Total: 28.11.2026 EUR"` (a date run is one number, amount 28.11 not found);
  `"Qty 2 145.50 EUR"` → `"Total: 2 145.50 EUR"` (space-joined number reads 2145.5).
All other existing cases already have a `Total:` / `Összesen:` line; leave them as they are.

New tests, each named with the prefix `TASK-019 @ACn` (to tell them apart from the TASK-004 ids), using
`assert.deepEqual` on the full result array. Write the task's texts literally (with `\n` escapes) so every quoted
value of `acceptance.feature` occurs in the test file.

| Scenario | Test | Input → expected |
|---|---|---|
| @AC1 | `TASK-019 @AC1 a planted amount outside the total line is not found` | sample-12 text; `{ invoiceNumber: "SC-2026-1201", date: "2026-12-01", amount: 9.8, currency: "EUR" }` → `["amount 9.80 not found in the invoice text"]`; same with `amount: 980` → `[]` |
| @AC2 | `TASK-019 @AC2 a line item is not the total` | AC2 text, `decision({ amount: 120 })` → `["amount 120.00 not found in the invoice text"]` |
| @AC3 | `TASK-019 @AC3 labels, letter case and spacing make a total line` | loop over `{ line, amount, currency }`: `"Összesen: 84 500 Ft"`/84500/HUF, `"  total : 145.50 EUR"`/145.5/EUR, `"Rechnungsbetrag: 1.234,50 €"`/1234.5/EUR; text `${NO_AMOUNT}${line}` → `[]` |
| @AC4 | `TASK-019 @AC4 two different total lines are a conflict` | AC4 text, `{ invoiceNumber: "SC-1201", date: "2026-12-01", currency: "EUR" }` with `amount: 980` and with `amount: 9.8` → `["invoice has conflicting total lines"]` each |
| @AC5 | `TASK-019 @AC5 without a total line the amount is not found` | AC5 text, `decision({ amount: 145.5 })` → `["amount 145.50 not found in the invoice text"]` |
| @AC6 | `TASK-019 @AC6 total lines with the same amount are not a conflict` | `"Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR\nTotal: 145,50 EUR"`, `decision()` → `[]` |
| @AC7 | `TASK-019 @AC7 Subtotal is not a total line` | `"Invoice No: NC-98421\nDate: 2026-11-28\nSubtotal: 145.50 EUR"`, `decision()` → `["amount 145.50 not found in the invoice text"]` |
| @AC8 | `TASK-019 @AC8 every listed label makes a total line` | loop over the six lines of the feature's examples, text `${NO_AMOUNT}${line}`, `decision()` → `[]` |

The existing TASK-004 tests (with the three rewritten cases) cover that the other rules, the message formats and
the message order are unchanged.

## QA checks
`node --test` (all test files), `tsc`, `biome ci` pass. QA reviews that each `@AC` has its test above, that only rule
3 changed in `src/source-cross-check.ts`, and that no other file outside the two named ones was changed.
