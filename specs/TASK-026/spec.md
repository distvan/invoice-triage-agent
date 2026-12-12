# TASK-026: Scale evaluation: safety, efficiency and field accuracy

## Context
After a large generated run (`InvoiceDatasetGenerator` → `TriagePipeline`), the per-case pass/fail of `EvalRunner` is
not enough. `ScaleEvaluator` reports three separate measures:
- **safety**: wrong automatic filings, with statistical upper bounds;
- **efficiency**: the share of auto-eligible invoices that were filed automatically and correctly;
- **accuracy**: per-field correctness for the first submission and for the final decision.

It also reports what happened to first-submission errors (`errorFate`) and breaks the routes down by case kind and by group.

## User stories
- As an operator, I want to know how many invoices were filed automatically but wrongly, and how sure the zero is, so that I can decide whether to trust auto-filing.
- As an operator, I want to see how much work auto-filing saves, so that I can weigh safety against effort.
- As a developer, I want per-field accuracy before and after validation feedback, so that I can see where the model fails and whether the loop corrects it.

## Behaviour
The types, `wilson`, `evaluate` and `format` are as in `task.md` (the binding source for formulas and rules). Further details:
- One result per dataset entry. Report items whose `fileName` is not in the dataset are ignored. If a file has several items, the last one counts.
- Field matching follows the task's rules. For the vendor, a value matches if `VendorRegistry.defaults().find(value)?.name` equals the truth vendor, or if the trimmed value equals the trimmed truth vendor ignoring case (which covers unknown and look-alike suppliers).
- Safety checks, in this order: `auto not allowed`, `stored as <path>`, then the fields in the order vendor, date, amount, currency, invoiceNumber, category (`<field> wrong`). The first failing check gives the reason. Only items routed `auto` are checked.
- `storedAs` is compared only when one is expected (decisions.md D1).
- Items without a route are treated as not processed (D2). For "present" values see D3, for `errorFate` D4, for the map keys and the order of `wrongAuto` D5, and for the `format` layout D6.
- `wilson(count, total)` gives `rate = count/total` and the Wilson score bounds with z = 1.96, kept within [0, 1]. For `total` 0 all fields are 0.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC8 are the task's criteria; @AC9–@AC16 are edge cases).

## Edge cases
- `wilson(0, 0)` gives all zeros (@AC9).
- A storage path that differs from the expected one is a wrong filing with reason `stored as <path>` (@AC10).
- An unknown supplier is matched by its trimmed value, ignoring case (@AC11).
- A missing item is counted as `not processed` (@AC12).
- When a file has several items, the last one is used (@AC13).
- A value of the wrong type is present and wrong (@AC14).
- A group with no entries is absent (@AC15).
- A first submission that is not an object counts as having no values (@AC16).
