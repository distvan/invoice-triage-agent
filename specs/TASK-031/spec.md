# TASK-031 Spec: Scale evaluation fixes

## Context
The first 1000-invoice evaluation by `ScaleEvaluator` (`src/scale-evaluator.ts`, TASK-026) had three problems:
- the safety bound ignored the actual number of wrong filings;
- `Needs_Manual_Review` escalations counted as wrong categories;
- totals on `conflicting_totals` invoices, which have two totals, counted as amount errors.

Only the evaluator changes. Everything else in TASK-026 stays the same: Wilson rates, `ruleOfThree`, wrong-filing
reasons, `byKind`, routes and `errorFate` for the fields other than `amount`.

## User stories
- As an evaluator of the triage harness, I want the safety upper bound to use the real error count, so that a run with
  errors does not look as safe as one without errors.
- As an evaluator, I want escalations to `Needs_Manual_Review` kept apart from wrong categories, so that safe
  behaviour does not count as inaccuracy.
- As an evaluator, I want ambiguous `conflicting_totals` amounts left out of the amount accuracy, so that the amount
  rate measures real extraction errors.

## Behaviour
1. `ScaleEvaluator.upperBound95(errors, n)` returns the exact one-sided 95% Clopper–Pearson upper bound. This is the
   `p` in [0, 1] at which P(X ≤ errors) = 0.05 for X ~ Binomial(n, p), found by bisection to within 1e-9. It returns
   0 when `n` is 0.
2. `safety.exactUpper95` = `upperBound95(<number of wrong auto filings>, n)`. `byGroup[g].exactUpper95` =
   `upperBound95(byGroup[g].wrongAuto, byGroup[g].n)`.
3. The safety line is `Safety: <k> wrong automatic filing(s) in <n> invoices (95% upper bound <x>%)`. It says
   `filing` when k = 1 and `filings` otherwise. `<x>` is the bound × 100 with two decimals, as before. This replaces
   the "always filings" part of TASK-026 D6.
4. For each entry with a truth, the first-submission category and the final-decision category are each classified as
   exactly one of the following (see decisions.md D1):
   - `correct`: equal to the truth category;
   - `escalated`: the value is `"Needs_Manual_Review"` and the truth category is something else;
   - `wrong`: any other value;
   - `missing`: no value.
   The report gets `categoryBreakdown.first` and `categoryBreakdown.final`, each `{ correct, escalated, wrong, missing }`.
5. `accuracy.first.category` and `accuracy.final.category` are `wilson(correct, correct + wrong)`.
6. Entries of kind `conflicting_totals` are not counted in the amount accuracy at all (neither count nor total, first
   or final), and they never count in `errorFate.amount`. The other fields of such entries count as before.
7. `format` adds the category table headed `| Category | Correct | Escalated | Wrong | Missing |` (see decisions.md D2).

## Edge cases
- `upperBound95(0, n)` equals `1 − 0.05^(1/n)`. Existing results (0.30% for 1000, 77.64% for 2, 0.01487 for 200)
  are unchanged.
- A truth of `Needs_Manual_Review` with the value `Needs_Manual_Review` is `correct`, not escalated.
- When `correct + wrong` is 0, the category rate is all zeros (the existing `wilson(0, 0)` rule).
- A dataset made only of `conflicting_totals` entries has an amount total of 0.

Acceptance criteria: see `acceptance.feature` (@AC1–@AC10).
