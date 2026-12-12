# TASK-031 Plan

## Files
- Modify `src/scale-evaluator.ts` (class `ScaleEvaluator`, named export; no new file, no new dependency).
- Modify `tests/scale-evaluator.test.ts` (add the tests below; update one existing test, see "Existing tests").
- Nothing else. `src/cli.ts` writes the report as JSON and prints `format`, so it needs no change.

## Types (`src/scale-evaluator.ts`)
```ts
export type CategoryCounts = { correct: number; escalated: number; wrong: number; missing: number };
export type ScaleReport = {
  // ...all existing keys unchanged...
  categoryBreakdown: { first: CategoryCounts; final: CategoryCounts };
};
```
Keep the safety key names (`wrongAuto`, `ruleOfThree` = `3 / n`, `exactUpper95`) as they are.

## `static upperBound95(errors: number, n: number): number`
Give it a `/** */` comment, e.g. "Exact one-sided 95% Clopper–Pearson upper bound for `errors` errors in `n` trials; 0 when n is 0."
- If `n === 0`, return 0.
- Bisection on `lo = 0`, `hi = 1`, 60 iterations (2^-60 < 1e-9):
  `mid = (lo + hi) / 2`; if `binomCdf(errors, n, mid) > 0.05` then `lo = mid`, else `hi = mid`.
  Return `(lo + hi) / 2`. The CDF falls as p rises. `mid` is never exactly 0 or 1.
- Write `binomCdf(k, n, p)` as a module-level function computed in log space, so it does not underflow at n = 1000:
  start with `logC = 0`. For `i = 0 .. min(k, n)`, add `exp(logC + i*log(p) + (n-i)*log(1-p))` to the sum, then
  `logC += log(n - i) - log(i + 1)`. Return the sum.
- When errors ≥ n the CDF is always 1, so the result converges towards 1. No special branch is needed.
- Remove the old `exactUpper(n)` helper. Use `upperBound95(wrongAuto.length, n)` for `safety.exactUpper95` and
  `upperBound95(group.wrongAuto, group.n)` for each `byGroup` entry.

## Category classification
Add a private method `#categoryClass(value: unknown, truth: InvoiceTruth): keyof CategoryCounts`:
- `!present(value)` → `"missing"`;
- `value === truth.category` → `"correct"`;
- `value === "Needs_Manual_Review"` → `"escalated"` (the truth is not NMR here, because that case was caught by the
  correct check);
- otherwise `"wrong"` (this covers `""` and values that are not strings; decisions.md D1).

In `evaluate`, inside the `truth !== null` branch:
- First value: `isRecord(first) ? first.category : undefined`. Final value: `decision === null ? undefined : decision.category`.
- Increment `firstBreakdown[cls]` and `finalBreakdown[cls]`.
- In the field loop, skip `category` when updating `firstCounts` and `finalCounts`. The category rate is computed
  from the breakdown.
- `errorFate.category` is unchanged (it still uses `#matches` and `present`). The task does not change it.

## Amount and `conflicting_totals`
- Track a total per field: `firstTotals` and `finalTotals` (`fieldRecord(() => 0)`), replacing the single
  `truthTotal` in the rate computation.
- For each truth entry and field: if `field === "amount" && entry.kind === "conflicting_totals"`, skip the accuracy
  count, the total and the errorFate update for that field. Do not use `continue` past the other fields. Only this
  field is skipped.
- For the other fields (not category) the total is +1 per truth entry, as before.
- Category: `firstTotals.category = first.correct + first.wrong` (the same for final), and
  `firstCounts.category = first.correct`.
- Change `#rates(counts, totals: Record<FieldName, number>)` to take a total per field.
- `#wrongReason` is unchanged. Safety still uses every field.

## `format`
- Safety line: `` `Safety: ${k} wrong automatic ${k === 1 ? "filing" : "filings"} in ${n} invoices (95% upper bound ${(x*100).toFixed(2)}%)` ``.
- The group table is unchanged in shape. It now shows the error-based bound.
- After the field accuracy table (after its trailing `""`), add:
  `"| Category | Correct | Escalated | Wrong | Missing |"`, `"|---|---|---|---|---|"`, then
  `| First submission | c | e | w | m |` and `| Final decision | c | e | w | m |`, then `""`. The error-fate table
  follows (decisions.md D2).
- Update the `format` doc comment to mention the category table.

## Existing tests
- `// @AC16` "a first submission that is not an object has no values": for `category`, the first total is now 0.
  Assert `total === 1` only for fields other than `category`. For category, assert `accuracy.first.category.total === 0`
  and `categoryBreakdown.first.missing === 1`.
- All other existing tests keep passing unchanged (0-error bounds are the same as before).
- The new tests carry the comment tag `// TASK-031 @ACn` so they do not clash with the TASK-026 tags already in the file.

## Testing approach (node:test, `tests/scale-evaluator.test.ts`)
The helpers `truth`, `entry`, `item` and `manyNormal` already exist. A "wrong auto filing" is an entry with
`cleanExpected` and `item(..., "auto", PATH, { ...t, amount: 10 }, t)`.

| Scenario | Test |
|---|---|
| @AC1 | `upperBound95(0,1000)`, `(1,1000)`, `(1,213)`, `(2,1000)`: `.toFixed(6)` equals `"0.002991"`, `"0.004735"`, `"0.022077"`, `"0.006282"`. |
| @AC2 | 999 × `manyNormal` + 1 wrong auto entry (normal group). `format` lines include `"Safety: 1 wrong automatic filing in 1000 invoices (95% upper bound 0.47%)"`. Also `report.safety.exactUpper95.toFixed(6) === "0.004735"`. |
| @AC3 | Entry A: truth category `"SaaS_Subscriptions"`, final decision category `"Needs_Manual_Review"`. Entry B: correct. `categoryBreakdown.final` deepEquals `{correct:1, escalated:1, wrong:0, missing:0}`. `accuracy.final.category` count 1, total 1, rate 1. |
| @AC4 | A single `"conflicting_totals"` entry with final amount ≠ truth. `accuracy.final.amount.total === 0` and `accuracy.first.amount.total === 0`. Vendor total is still 1. |
| @AC5 | `format(evaluate([], manyNormal(3)))` lines include `"| Category | Correct | Escalated | Wrong | Missing |"`. The table comes after the accuracy header and before the error-fate header. |
| @AC6 | `upperBound95(0, 0) === 0`. |
| @AC7 | Same data as @AC2. `format` lines include `"| normal | 1000 | 1 | 0.47% |"`. |
| @AC8 | 998 normal + 2 wrong auto entries. Lines include `"Safety: 2 wrong automatic filings in 1000 invoices (95% upper bound 0.63%)"`. |
| @AC9 | Entry 1: first submission category `"Office_Supplies"`, truth `"Cloud_Infrastructure"`. Entry 2: the first submission object has no `category` key. `categoryBreakdown.first` deepEquals `{correct:0, escalated:0, wrong:1, missing:1}`. `accuracy.first.category` count 0, total 1. `format` lines include `"| First submission | 0 | 0 | 1 | 1 |"`. |
| @AC10 | A `"conflicting_totals"` entry with first amount 9.8 and truth 145.5. `errorFate.amount` deepEquals all zeros. |

The QA gate runs `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`) and `biome ci`. Use no `any` and no `!`.
