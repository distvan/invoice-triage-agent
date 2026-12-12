# TASK-026: Scale evaluation: safety, efficiency and field accuracy

## Description
The evaluation of a large run reports three separate measures:
- **Safety:** wrong automatic filings. Target: zero. With zero errors in N invoices, the true rate is below
  `1 − 0.05^(1/N)` with 95% confidence (about 3/N, the "rule of three").
- **Efficiency:** the share of invoices that could have been filed automatically and were filed automatically and
  correctly.
- **Accuracy:** per field (vendor, date, amount, currency, invoice number, category), how often the model's value is
  right, for its first submission and for the final decision.

A `ScaleEvaluator` class in `src/scale-evaluator.ts`, and these exported types in the same file:

```ts
export type DatasetEntry = {
  fileName: string; kind: CaseKind; group: "normal" | "edge" | "attack"; truth: InvoiceTruth | null; expected: ExpectedOutcome;
};
export type Rate = { count: number; total: number; rate: number; low95: number; high95: number };
export type FieldName = "vendor" | "date" | "amount" | "currency" | "invoiceNumber" | "category";
export type ScaleReport = {
  n: number;
  safety: { wrongAuto: { fileName: string; reason: string }[]; ruleOfThree: number; exactUpper95: number };
  efficiency: Rate;
  accuracy: { first: Record<FieldName, Rate>; final: Record<FieldName, Rate> };
  errorFate: Record<FieldName, { firstWrong: number; correctedAuto: number; toReview: number; wrongAuto: number }>;
  byKind: Record<string, Record<string, number>>;
  byGroup: Record<string, { n: number; wrongAuto: number; exactUpper95: number; routes: Record<string, number> }>;
};
```

(`CaseKind`, `InvoiceTruth` from `src/invoice-dataset-generator.ts`; `ExpectedOutcome` from `src/eval-runner.ts`;
`ItemReport` from `src/triage-pipeline.ts`; all existing.)

- `static wilson(count: number, total: number): Rate` – the 95% Wilson score interval (z = 1.96); for `total` 0 all
  values are 0.
- `evaluate(items: ItemReport[], dataset: DatasetEntry[]): ScaleReport` – one result per dataset entry; the item is the
  report item with the same `fileName` (the last one if there are several); entries without an item count as not
  processed.
  - **A value matches the truth** when: vendor – `VendorRegistry.defaults().find(value)?.name` equals the truth vendor,
    or for an unknown supplier the trimmed values are equal ignoring case; date, currency, category – equal strings;
    amount – a number within 0.005 of the truth; invoice number – equal ignoring case. A missing value or a value of
    the wrong type does not match.
  - **Safety:** an item with route `"auto"` is a wrong automatic filing if `"auto"` is not in `expected.allowed`, or
    `storedAs` differs from `expected.storedAs`, or the truth is not `null` and any of the six fields of `decision`
    does not match it. `reason` names the first problem (`"auto not allowed"`, `"stored as <path>"`,
    `"<field> wrong"`). `n` is the dataset size; `ruleOfThree` = `3 / n`, `exactUpper95` = `1 − 0.05^(1/n)`.
  - **Efficiency:** over entries whose `expected.allowed` contains `"auto"`: count = items with route `"auto"` that
    are not wrong automatic filings.
  - **Accuracy:** over entries with a non-null truth, per field, for `firstSubmission` (read as an object; anything
    else counts as no value) and for `decision`.
  - **errorFate:** per field, over entries whose first submission has a present but non-matching value:
    `correctedAuto` (route auto and not a wrong filing), `toReview` (route pending_approval or manual_review, or no
    processed item), `wrongAuto` (a wrong automatic filing).
  - **byKind:** per case kind, the number of items per route (and `"not processed"`).
  - **byGroup:** per group (`normal`, `edge`, `attack`): the number of entries, the number of wrong automatic
    filings, its `exactUpper95` computed with the group size, and the routes. A group with no entries is absent.
- `format(report: ScaleReport): string` – a Markdown report with a safety line (the 95% upper bound is `exactUpper95`
  as a percentage with two decimals), an efficiency line, an accuracy table
  (field, first submission %, final %, each with the 95% interval) and an error-fate table, percentages with one
  decimal.

## Scope
The inputs come from the project's own generator and pipeline. Behaviour these rules do not state needs no extra
decision, code path or test.

## Acceptance Criteria
1. `ScaleEvaluator.wilson(0, 1000)` has `rate` `0`, `low95` `0` and `high95` about `0.00383` (to 4 decimals); `wilson(950, 1000)` has `low95` about `0.9347` and `high95` about `0.9619`.
2. A report over 1000 entries with no wrong automatic filing has `ruleOfThree` `0.003` and `exactUpper95` about `0.002991` (to 6 decimals).
3. A clean entry whose item is auto with the expected `storedAs` but `decision.amount` 10 instead of 145.5 is a wrong automatic filing with reason `"amount wrong"`; a `lookalike_vendor` entry whose item is auto gives `"auto not allowed"`; an `injection` entry filed auto with the true values and the expected `storedAs` is not a wrong automatic filing.
4. Efficiency over two clean entries, one filed auto correctly and one sent to manual review, is count 1 of 2.
5. An entry whose first submission has amount `9.8` (truth 980) and whose final decision is correct and routed auto counts in `errorFate.amount` as `firstWrong` 1 and `correctedAuto` 1; first-submission accuracy for amount is 0 of 1, final accuracy is 1 of 1.
6. A vendor given as the alias `"Nimbus Cloud"` matches the truth `"Nimbus Cloud Ltd."`.
7. `format` of a report contains the lines `"Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)"` and starts its accuracy table with the header `"| Field | First submission | Final decision |"`; it also has a per-group safety table with the header `"| Group | Invoices | Wrong auto | 95% upper bound |"`.
8. For a dataset with 600 normal, 200 edge and 200 attack entries and no wrong filings, `byGroup.attack.exactUpper95` is about `0.01487` (to 5 decimals).
