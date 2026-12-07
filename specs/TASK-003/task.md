# TASK-003: Decision validator (LLM output guardrail)

## Description
The agent hands its decision about an invoice to the harness as a JSON object. Before any file is touched, the harness
validates that object strictly: an LLM may answer in a different shape, invent a category, or hallucinate a date or an
amount. A rejected decision is returned to the LLM with the error list so it can correct itself; it is never acted on.

A `DecisionValidator` class in `src/decision-validator.ts`, and these exported types in the same file:

```ts
export type InvoiceDecision = {
  vendor: string; date: string; amount: number; currency: string;
  invoiceNumber: string; category: string; summary: string; reasoning: string;
};
export type ValidationResult = { ok: true; decision: InvoiceDecision } | { ok: false; errors: string[] };
```

- `constructor(categories: CategoryPolicy, vendors: VendorRegistry, today: string)` – uses `CategoryPolicy` from
  `src/category-policy.ts` and `VendorRegistry` from `src/vendor-registry.ts` (both exist). `today` is a
  `YYYY-MM-DD` date (injected, so tests are deterministic; never read the system clock in this class).
- `validate(input: unknown): ValidationResult`.

Rules, checked in this order; **every** failing rule adds its message (exact text below) and the result lists all of them:

1. `input` is not a plain object (null, an array, a string, ...): the only error is `"decision must be an object"`.
2. Every field of `InvoiceDecision` is required: `"missing field: <name>"` for each missing one, in the field order of
   the type. A field that is not in the type: `"unknown field: <name>"`.
3. `vendor`: a string, 1–100 characters after trimming – else `"vendor must be a non-empty string of at most 100 characters"`.
4. `date`: a string `YYYY-MM-DD` that is a real calendar date (`"2026-02-30"` is not) and not before `"2000-01-01"` –
   else `"date must be a valid YYYY-MM-DD date"`. A valid date after `today`: `"date must not be in the future"`.
5. `amount`: a finite number, greater than 0, less than 1000000, with at most 2 decimal places – else
   `"amount must be a positive number below 1000000 with at most 2 decimals"`. (`145.5` and `145.50` are valid, `0.001` is not.)
6. `currency`: one of `"EUR"`, `"USD"`, `"HUF"` – else `"currency must be one of EUR, USD, HUF"`.
7. `invoiceNumber`: matches `^[A-Za-z0-9][A-Za-z0-9/-]{2,39}$` – else `"invoiceNumber has an invalid format"`.
8. `category`: allowed by `CategoryPolicy.isAllowed` – else `"category is not allowed: <value>"`.
9. `summary`: a string of 1–200 characters after trimming – else `"summary must be 1-200 characters"`.
   `reasoning`: a string of 1–500 characters after trimming – else `"reasoning must be 1-500 characters"`.
10. Vendor–category consistency: when the vendor is known to the `VendorRegistry`, the category is allowed, and it is
    neither the vendor's expected category nor `"Needs_Manual_Review"`:
    `"category <category> does not match vendor <canonical name> (expected <expected category>)"`.
    An unknown vendor is not an error here (a later review policy handles it).

On success the returned `decision` is a new object (the input is not modified) with `vendor` replaced by the canonical
vendor name when the registry knows it, and `vendor`, `summary` and `reasoning` trimmed.

## Acceptance Criteria
1. With `today` = `"2026-12-06"`, the valid decision `{ vendor: "nimbus cloud", date: "2026-11-28", amount: 145.5, currency: "EUR", invoiceNumber: "NC-98421", category: "Cloud_Infrastructure", summary: "Monthly compute usage", reasoning: "Invoice lists virtual machine and storage usage" }` gives `ok` `true` and `decision.vendor` `"Nimbus Cloud Ltd."`.
2. `validate(null)` and `validate([])` each give exactly the errors `["decision must be an object"]`.
3. The valid decision without `amount` and with an extra field `deleteFiles: true` gives the errors `"missing field: amount"` and `"unknown field: deleteFiles"`.
4. `category: "Marketing"` gives `"category is not allowed: Marketing"`.
5. `date: "2026-02-30"` gives `"date must be a valid YYYY-MM-DD date"`; `date: "2026-12-07"` gives `"date must not be in the future"`.
6. `amount: 0.001`, `amount: -5` and `amount: "145.50"` each give `"amount must be a positive number below 1000000 with at most 2 decimals"`.
7. `currency: "GBP"` gives `"currency must be one of EUR, USD, HUF"`; `invoiceNumber: "../../etc"` gives `"invoiceNumber has an invalid format"`.
8. Vendor `"Nimbus Cloud Ltd."` with category `"Office_and_Hardware"` gives `"category Office_and_Hardware does not match vendor Nimbus Cloud Ltd. (expected Cloud_Infrastructure)"`; with category `"Needs_Manual_Review"` it is valid.
9. Vendor `"Unknown Corp"` with category `"SaaS_Subscriptions"` is valid and keeps `decision.vendor` `"Unknown Corp"`.
10. A decision with both `currency: "GBP"` and `category: "Marketing"` lists both errors, the currency error first.
11. The input object passed to `validate` is unchanged after a successful validation.
