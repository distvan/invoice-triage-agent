# Spec: TASK-004 Cross-check extracted data against the source text

## Context
An LLM can make up an amount or a date, and a prompt hidden in an invoice can try to change what it reports. After
`DecisionValidator` (TASK-003) has accepted a decision, the harness checks four key values against the raw text it
extracted from the PDF: each must literally occur in that text. The check is deterministic and uses no LLM.

## User stories
- As the harness, I want the invoice number, date, amount and currency of a decision confirmed by the invoice text, so
  that a hallucinated or injected value is caught before anything is filed.
- As the operator, I want every mismatch named with the value the agent reported, in a fixed order, so that a manual
  review sees at once what did not match.

## Behaviour
Public API, `src/source-cross-check.ts`:
- `export type CrossCheckInput = { invoiceNumber: string; date: string; amount: number; currency: string };`
- `new SourceCrossCheck()`; `check(decision: CrossCheckInput, sourceText: string): string[]`.
- `check` applies the task's rules 1–4 and returns one message per value that is not found, in the order invoice
  number, date, amount, currency, with the task's exact messages. `[]` means all four were found. It never throws and
  does not modify its inputs. Each value is searched in the whole text independently; one matching occurrence is
  enough.

Interpretations of the rules: see decisions.md D1 (letters and digits around the invoice number), D2 (currency as a
whole word, symbols), D3 (digit boundary of date forms), D4 (exact date forms), D5 (reading numbers), D6 (values in
the messages).

## Acceptance criteria
Criteria 1–9 are the task's acceptance criteria (task AC5 and AC6 each split in two); 10–18 cover edge cases. Each is
a tagged scenario in `acceptance.feature` (`@AC1` … `@AC18`):

1. AC1 text and decision: no mismatch.
2. Amount `10`: only the amount message `10.00`.
3. Invoice number `"NC-9842"` (prefix of a longer token): only the invoice-number message.
4. Separated amounts and `€` / `Ft` currency forms match.
5. The four listed date forms match `2026-11-28`.
6. The US form `"11/28/2026"` does not match.
7. No currency in the text: currency message for `USD`.
8. `"$"` matches `USD`.
9. Every value wrong: four messages in the fixed order.
10. The invoice number is matched case-insensitively.
11. The invoice number touching a letter or digit is not found (D1).
12. A day below 10 is found with or without a leading zero in the allowed forms.
13. Other date forms do not match (D3, D4).
14. Number reading: formats that are read as the amount (D5).
15. Number reading: runs that are not the amount (D5).
16. Currency found as a whole word or symbol, case-insensitively (D2).
17. Currency code inside a longer word is not found (D2).
18. Amount message format without thousands separator (D6).

## Edge cases
- Empty text: all four messages.
- A number separated by a non-breaking space (`"1 234,50"`) is read as 1234.5.
- The invoice number occurs once inside a longer token and once on its own: found.
- A month name in any letter case (`"NOVEMBER 28, 2026"`) matches.

## Out of scope
- Other number, date or currency forms than those listed (they simply do not match).
- Guarding against hostile JavaScript values; the inputs are trusted harness data (task Scope).
- Changes to `CategoryPolicy`, `VendorRegistry`, `DecisionValidator` or any configuration file.
