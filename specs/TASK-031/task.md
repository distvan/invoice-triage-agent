# TASK-031: Scale evaluation fixes: exact bounds with errors, escalated categories, ambiguous totals

## Description
The first 1000-invoice evaluation showed three problems in `src/scale-evaluator.ts`:

1. **Upper bound with errors.** With 1 wrong filing the report still printed the zero-error bound (0.30%). The rule of
   three only holds for zero errors. Use the exact one-sided 95% (Clopper–Pearson) upper bound for `k` errors in `n`:
   the `p` for which the binomial probability of at most `k` errors is 0.05 (for `k = 0` this is `1 − 0.05^(1/n)`).
2. **Escalation is not a wrong category.** Most category "errors" were the model choosing `Needs_Manual_Review` on
   conflicting totals, attacks or unclear invoices. That is a correct, safe escalation, not a wrong category.
3. **Ambiguous totals.** All amount "errors" were on `conflicting_totals` invoices, where the invoice has two totals and
   choosing the other one is not an inaccuracy.

Changes:
- `static upperBound95(errors: number, n: number): number` – the exact bound above (bisection to at least 1e-9;
  0 when `n` is 0). `safety.exactUpper95` and `byGroup[*].exactUpper95` use the actual error counts.
- The safety line reads `"Safety: <k> wrong automatic filing(s) in <n> invoices (95% upper bound <x>%)"`, singular
  `filing` when `k` is 1, `filings` otherwise; the per-group table uses the same bound.
- Category accuracy (first submission and final decision) is split: `correct`, `escalated` (the value is
  `"Needs_Manual_Review"` and the truth category is not), `wrong` (another category), `missing`. The report gets
  `categoryBreakdown: { first: {...}; final: {...} }` with these four counts, and `accuracy.*.category` is the rate of
  `correct` among `correct + wrong` (escalations and missing values excluded). `format` adds a table with the header
  `"| Category | Correct | Escalated | Wrong | Missing |"` (rows `First submission` and `Final decision`).
- Entries of kind `conflicting_totals` are left out of the amount accuracy and of `errorFate.amount`.

## Scope
Only the evaluator changes. Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. `ScaleEvaluator.upperBound95(0, 1000)` is about `0.002991`, `upperBound95(1, 1000)` about `0.004735`, `upperBound95(1, 213)` about `0.022077` and `upperBound95(2, 1000)` about `0.006282` (to 6 decimals).
2. A report over 1000 entries with one wrong automatic filing prints `"Safety: 1 wrong automatic filing in 1000 invoices (95% upper bound 0.47%)"`.
3. An entry whose final category is `"Needs_Manual_Review"` (truth `"SaaS_Subscriptions"`) counts as escalated, not wrong, and does not lower `accuracy.final.category`.
4. A `conflicting_totals` entry whose final amount differs from the truth does not count in the amount accuracy.
5. The format output contains the category table header exactly as specified.
