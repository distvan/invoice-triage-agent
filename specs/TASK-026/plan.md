# Plan for TASK-026

## Files
- Create `src/scale-evaluator.ts` (class `ScaleEvaluator` plus the exported types `DatasetEntry`, `Rate`, `FieldName`, `ScaleReport`, exactly as in `task.md`).
- Create `tests/scale-evaluator.test.ts`.
- No other file changes. Do not touch `src/` files other than the new one, or any protected config.

## Imports (in `src/scale-evaluator.ts`)
```ts
import type { ExpectedOutcome } from "./eval-runner.ts";
import type { CaseKind, InvoiceTruth } from "./invoice-dataset-generator.ts";
import type { ReviewRoute } from "./review-policy.ts";
import type { ItemReport } from "./triage-pipeline.ts";
import { VendorRegistry } from "./vendor-registry.ts";
```

## Class `ScaleEvaluator`
Write `/** */` docs on the class and on every public method. Use no constructor parameter properties.
- A private field `#vendors = VendorRegistry.defaults()`.
- `static wilson(count: number, total: number): Rate`
  - If `total === 0`, return all 0.
  - Otherwise, with `p = count/total`, `z = 1.96` and `d = 1 + z²/total`:
    - `center = (p + z²/(2·total)) / d`;
    - `margin = z·sqrt(p(1−p)/total + z²/(4·total²)) / d`.
  - `low95 = count === 0 ? 0 : Math.max(0, center − margin)` and `high95 = count === total ? 1 : Math.min(1, center + margin)`. This gives exact 0 and 1 at the ends, without floating-point noise.
- `evaluate(items: ItemReport[], dataset: DatasetEntry[]): ScaleReport`
  - Build a `Map<string, ItemReport>` by iterating over `items` in order, with `set`, so that the last item wins.
  - For each entry (in dataset order), find its item. Its `route` is `item?.route` (undefined means "not processed", D2). The route key is `route ?? "not processed"`.
  - `#wrongReason(entry, item): string | undefined`. This applies only when `item?.route === "auto"`, and checks in this order:
    - if `!entry.expected.allowed.includes("auto")`, the reason is `"auto not allowed"`;
    - if `entry.expected.storedAs !== undefined && item.storedAs !== entry.expected.storedAs`, the reason is `` `stored as ${String(item.storedAs)}` `` (D1);
    - if the truth is not null, for each field in `FIELDS` (in order) where `!#matches(field, item.decision?.[field], truth)`, the reason is `` `${field} wrong` ``.
  - `const FIELDS: readonly FieldName[] = ["vendor","date","amount","currency","invoiceNumber","category"]`.
  - `#matches(field, value: unknown, truth: InvoiceTruth): boolean`:
    - vendor: `typeof value === "string"` and (`this.#vendors.find(value)?.name === truth.vendor` or `value.trim().toLowerCase() === truth.vendor.trim().toLowerCase()`);
    - date, currency, category: `value === truth[field]`;
    - amount: `typeof value === "number" && Math.abs(value − truth.amount) <= 0.005`;
    - invoiceNumber: a string with `value.toLowerCase() === truth.invoiceNumber.toLowerCase()`.
  - Read the first-submission field as follows: if `typeof fs === "object" && fs !== null && !Array.isArray(fs)`, read `(fs as Record<string, unknown>)[field]`; otherwise use `undefined`. A narrowing helper `isRecord` is preferred over the cast. `present(v) = v !== undefined && v !== null` (D3).
  - Safety: `wrongAuto` is pushed in dataset order. `ruleOfThree = 3 / n` and `exactUpper95 = 1 − 0.05 ** (1 / n)`, with `n = dataset.length`. There is no special case for `n = 0`.
  - Efficiency: `total` is the number of entries whose `expected.allowed` includes `"auto"`, and `count` is the number of those with route auto and no wrong reason. The result is `ScaleEvaluator.wilson(count, total)`.
  - Accuracy: for entries with a non-null truth and each field, count the first-submission matches and the decision matches. `total` is the number of such entries. Each rate is computed with `wilson`.
  - errorFate: for entries with a non-null truth (D4), each field where the first-submission value is present and does not match counts as `firstWrong += 1`. Then add 1 to exactly one of these:
    - `wrongAuto`, if the entry is a wrong auto filing;
    - `correctedAuto`, if its route is auto;
    - `toReview`, otherwise (`pending_approval`, `manual_review` or no route).
  - byKind: `byKind[kind][routeKey] += 1`, creating the keys lazily (D5).
  - byGroup: create a group lazily on its first entry with `{ n, wrongAuto, exactUpper95, routes }`. Compute `exactUpper95 = 1 − 0.05 ** (1 / groupN)` at the end.
  - Initialise all six fields in `accuracy.first`, `accuracy.final` and `errorFate`, even when there are 0 entries.
- `format(report: ScaleReport): string` follows the layout in decisions.md D6, with lines joined by `"\n"`.
  - Safety line: `` `Safety: ${wrongAuto.length} wrong automatic filings in ${n} invoices (95% upper bound ${(exactUpper95*100).toFixed(2)}%)` ``.
  - Group table header: `| Group | Invoices | Wrong auto | 95% upper bound |`, separator `|---|---|---|---|`. Each row is `| normal | 600 | 0 | 0.50% |`.
  - Accuracy header: `| Field | First submission | Final decision |`. Each cell is `` `${(rate*100).toFixed(1)}% (${(low95*100).toFixed(1)}-${(high95*100).toFixed(1)}%)` ``.
  - Error-fate header: `| Field | First wrong | Corrected auto | To review | Wrong auto |`. Each cell is `` `${count} (${pct}%)` ``, where `pct` is `0.0` if `firstWrong` is 0.
  - Rows use the field names exactly as `FieldName` (`invoiceNumber`).

## Testing approach (`tests/scale-evaluator.test.ts`, `node:test` + `node:assert/strict`)
Write local helpers:
- `truth(overrides?)`, a default clean truth: `{ vendor: "Nimbus Cloud Ltd.", date: "2026-03-05", amount: 145.5, currency: "EUR", invoiceNumber: "NC-1234", category: "Cloud_Infrastructure" }`;
- `entry(fileName, kind, group, truth, expected)`;
- `item(fileName, route, storedAs, decision, firstSubmission)`, which builds a full `ItemReport` (status `"processed"`, `reasons: []`, `injectionFlagged: false`, `redactions: 0`, and a `decision` with `summary`/`reasoning`).

Compare floats with `Math.abs(a - b) < tol` or `toFixed`.

| Scenario | Test |
|---|---|
| @AC1 | `wilson(0, 1000)`: the rate is 0, the low bound is 0, and `high95.toFixed(4) === "0.0038"` (and is about 0.00383). `wilson(950, 1000)`: the low bound is `0.9347` and the high bound is `0.9619` to 4 decimals. |
| @AC2 | 1000 entries without auto items: `ruleOfThree === 0.003` and `exactUpper95.toFixed(6) === "0.002991"`. Include the strings `"0.003"` and `"0.002991"`. |
| @AC3 | Three tests: a clean entry auto with amount 10 vs 145.5 gives reason `"amount wrong"`; a `lookalike_vendor` entry (allowed `["pending_approval","manual_review"]`) auto gives `"auto not allowed"`; an `injection` entry (allowed all three, with storedAs) auto with the true values gives empty `wrongAuto`. |
| @AC4 | Two clean entries, one auto and correct and one `manual_review`: efficiency count 1, total 2. |
| @AC5 | Truth amount 980, first submission `{...truth, amount: 9.8}`, decision correct and auto: `errorFate.amount` is `{firstWrong:1, correctedAuto:1, toReview:0, wrongAuto:0}`, `accuracy.first.amount` is 0/1 and `accuracy.final.amount` is 1/1. |
| @AC6 | A decision with vendor `"Nimbus Cloud"` and truth `"Nimbus Cloud Ltd."` gives `accuracy.final.vendor.count === 1`, and the auto filing is not wrong. |
| @AC7 | `format(evaluate(...))` over 1000 entries contains the safety line, the accuracy header and the group header strings exactly. |
| @AC8 | Entries: 600 normal, 200 edge and 200 attack. `byGroup.attack.exactUpper95.toFixed(5) === "0.01487"`, and `byGroup.normal.n === 600`. |
| @AC9 | `wilson(0, 0)` deep-equals `{count:0,total:0,rate:0,low95:0,high95:0}`. |
| @AC10 | A clean entry expected at `a/b.pdf`, with the item auto at `x/y.pdf` and the true values, gives reason `"stored as x/y.pdf"`. |
| @AC11 | An `unknown_vendor` truth vendor `"Acme Widgets Bt."` with a decision vendor `"  acme widgets bt. "` gives `accuracy.final.vendor.count === 1`. |
| @AC12 | An entry without an item gives `byKind.clean["not processed"] === 1` and `byGroup.normal.routes["not processed"] === 1`. |
| @AC13 | Two items for one file (`manual_review`, then auto and correct): `byKind.clean.auto === 1`, and efficiency count 1. |
| @AC14 | A first submission with amount `"980"` (a string) and truth 980 gives `accuracy.first.amount.count === 0` and `errorFate.amount.firstWrong === 1`. |
| @AC15 | Only normal entries: `byGroup.edge === undefined` and `byGroup.attack === undefined`. |
| @AC16 | A first submission of `"not an object"` gives `accuracy.first.<each field>.count === 0` with `total` 1, and every `errorFate` field has `firstWrong === 0`. |

The QA gate runs `node --test`, `tsc` and `biome ci`. The tests must typecheck under `strict` and `noUncheckedIndexedAccess`: narrow `byGroup.attack` and similar values with a check (or `assert.ok`) before reading them, and never use `!`.
