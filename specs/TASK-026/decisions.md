# Decisions for TASK-026

D1: When `expected.storedAs` is absent, an auto-filed item's storage path is not checked (it cannot cause `"stored as <path>"`). The `<path>` in that reason is the item's own `storedAs`, or `undefined` if it has none. Why: the same rule as `EvalRunner`, which compares `storedAs` only when one is expected.

D2: A report item without a route (status `skipped` or `failed`) is treated like a missing item. It counts as `"not processed"` in `byKind` and `byGroup.routes`, counts as `toReview` in `errorFate`, and is never an automatic filing. Its `firstSubmission` and `decision` are still used for accuracy and `errorFate`. Why: such an item was not filed, so a human must look at the invoice.

D3: A field value is "present" when the field exists and is neither `undefined` nor `null`. A present value of the wrong type (e.g. amount `"980"` as a string) is present and does not match, so it counts as `firstWrong`. Why: a value of the wrong type is a wrong answer, not a missing one.

D4: `errorFate` covers only entries with a non-null truth. Entries without a truth never count in it. Why: a value can only be wrong against a truth.

D5: `byKind[kind]` and `byGroup[group].routes` contain only route keys (`auto`, `pending_approval`, `manual_review`, `not processed`) with a count of at least 1. `byKind` contains only kinds that occur in the dataset. `safety.wrongAuto` lists the wrong filings in dataset order. Why: absent keys mean zero, as with absent groups in the task.

D6: `format` writes these blocks in this order, separated by blank lines:
- the title `# Scale evaluation`;
- the safety line;
- the efficiency line `Efficiency: <count> of <total> auto-eligible invoices filed automatically and correctly (<rate>%, 95% CI <low>-<high>%)`;
- the per-group table (one row per present group in the order normal, edge, attack, with the bound as a percentage with two decimals);
- the accuracy table (one row per field in the order vendor, date, amount, currency, invoiceNumber, category, each cell `<rate>% (<low>-<high>%)`);
- the error-fate table `| Field | First wrong | Corrected auto | To review | Wrong auto |`, with the count of `firstWrong`, then each fate as `<count> (<percent of firstWrong>%)`, where the percentage is `0.0` when `firstWrong` is 0.

The safety line always says "filings". Why: the task fixes only the safety line and two headers, and a fixed layout keeps reports comparable between runs.
