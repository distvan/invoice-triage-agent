# TASK-006: Human-in-the-loop review policy

## Description
An enterprise finance automation must not guess. After the agent's decision has been validated and cross-checked,
the harness decides deterministically whether the invoice can be filed automatically, needs a person's approval, or
must be reviewed manually. The decision is rule-based on purpose: the LLM's own claim of confidence is not used.

A `ReviewPolicy` class in `src/review-policy.ts`, and these exported types in the same file:

```ts
export type ReviewRoute = "auto" | "pending_approval" | "manual_review";
export type ReviewInput = {
  decision: InvoiceDecision | null;      // null: the decision never passed validation
  crossCheckErrors: readonly string[];   // from SourceCrossCheck
  injectionFlagged: boolean;             // from InjectionScanner
  vendorKnown: boolean;                  // from VendorRegistry
};
export type ReviewOutcome = { route: ReviewRoute; reasons: string[] };
```

`InvoiceDecision` is imported as a type from `src/decision-validator.ts` (exists).

- `constructor(thresholds?: Readonly<Record<string, number>>)` – the approval threshold per currency; the default is
  `{ EUR: 500, USD: 550, HUF: 200000 }`. A currency without a threshold always needs approval.
- `decide(input: ReviewInput): ReviewOutcome`.

Every rule that applies adds its reason (exact text), in this order:

1. `decision` is `null`: `"decision failed validation"`.
2. `injectionFlagged`: `"possible prompt injection in the invoice text"`.
3. `crossCheckErrors` is not empty: `"extracted data does not match the invoice text"`.
4. `decision.category` is `"Needs_Manual_Review"`: `"agent requested manual review"`.
5. `vendorKnown` is `false`: `"unknown vendor"`.
6. `decision.amount` is **above** the threshold of its currency (equal is not above):
   `"amount above approval threshold (<threshold> <currency>)"`, e.g. `"amount above approval threshold (500 EUR)"`;
   for a currency without a threshold: `"no approval threshold for currency <currency>"`.

The route: `"manual_review"` if any of rules 1–4 applied; otherwise `"pending_approval"` if rule 5 or 6 applied;
otherwise `"auto"` with an empty `reasons` list. Rules 4–6 need a decision and are skipped when it is `null`.

## Scope
`ReviewInput` is built by the harness: when `decision` is not `null` it has passed `DecisionValidator`, and the thresholds given to the constructor are positive numbers. Behaviour these rules do not state is out of scope: it needs no extra decision, code path or test. Do not guard against hostile JavaScript values (getters, Proxies, non-enumerable properties, class instances, bigint, cyclic objects): every value comes from the harness's own code, as the types say.

## Acceptance Criteria
1. A known vendor, no cross-check errors, not flagged, category `"Cloud_Infrastructure"`, amount `145.5` `"EUR"`: route `"auto"`, reasons `[]`.
2. The same with amount `500` is `"auto"`; with amount `500.01` it is `"pending_approval"` with reasons `["amount above approval threshold (500 EUR)"]`.
3. Amount `250000` `"HUF"` gives `"pending_approval"` with `"amount above approval threshold (200000 HUF)"`; with `new ReviewPolicy({ EUR: 500 })`, amount `10` `"USD"` gives `"pending_approval"` with `"no approval threshold for currency USD"`.
4. An unknown vendor with amount `900` `"EUR"` gives `"pending_approval"` with reasons `["unknown vendor", "amount above approval threshold (500 EUR)"]`.
5. `injectionFlagged: true` on an otherwise clean, known, low-amount invoice gives `"manual_review"` with reasons `["possible prompt injection in the invoice text"]`.
6. `decision: null`, `injectionFlagged: true`, `vendorKnown: false` gives `"manual_review"` with reasons `["decision failed validation", "possible prompt injection in the invoice text"]`.
7. A cross-check error together with an amount of `900` `"EUR"` gives `"manual_review"` with reasons `["extracted data does not match the invoice text", "amount above approval threshold (500 EUR)"]`.
8. Category `"Needs_Manual_Review"` gives `"manual_review"` with `"agent requested manual review"`.
