VERDICT: PASS

# Review: TASK-006 Human-in-the-loop review policy

`src/review-policy.ts` exports `ReviewRoute`, `ReviewInput` and `ReviewOutcome` exactly as the task gives them, plus a named `export class ReviewPolicy`. Its constructor uses `thresholds ?? DEFAULT_THRESHOLDS` with the defaults `{ EUR: 500, USD: 550, HUF: 200000 }`. The threshold lookup uses `Object.hasOwn` and narrows on `undefined`. Rules 1–3 always run. Rules 4–6 run only when there is a decision. The manual reasons (rules 1–4) come before the approval reasons (rules 5–6), so the rule order holds. The route is picked from those two lists. Each assertion below uses `assert.deepEqual` on the full `{ route, reasons }` object, so a wrong route, a wrong reason text or a wrong order would make it fail.

## Acceptance scenarios
- [x] @AC1 A clean, small invoice from a known vendor is filed automatically: test "@AC1 ..." asserts `assert.deepEqual(policy.decide(clean(decision({ amount: 145.5, currency: "EUR" }))), { route: "auto", reasons: [] });`.
- [x] @AC2 The EUR threshold is exclusive (500 → auto): test "@AC2 ..." asserts `assert.deepEqual(policy.decide(clean(decision({ amount: 500, currency: "EUR" }))), { route: "auto", reasons: [] });`.
- [x] @AC2 The EUR threshold is exclusive (500.01 → pending_approval): the same test asserts `policy.decide(clean(decision({ amount: 500.01, currency: "EUR" })))` equals `{ route: "pending_approval", reasons: ["amount above approval threshold (500 EUR)"] }`.
- [x] @AC3 An amount above the HUF threshold needs approval: test "@AC3 an amount above the HUF threshold ..." asserts `decision({ amount: 250000, currency: "HUF" })` → `reasons: ["amount above approval threshold (200000 HUF)"]` with `route: "pending_approval"`.
- [x] @AC3 A currency without a threshold always needs approval: test "@AC3 a currency without a threshold ..." uses `new ReviewPolicy({ EUR: 500 })` and asserts `decision({ amount: 10, currency: "USD" })` → `{ route: "pending_approval", reasons: ["no approval threshold for currency USD"] }`.
- [x] @AC4 An unknown vendor with a large amount needs approval: test "@AC4 ..." sets `vendorKnown: false` with `decision({ amount: 900, currency: "EUR" })` and asserts `reasons: ["unknown vendor", "amount above approval threshold (500 EUR)"]` with `route: "pending_approval"`.
- [x] @AC5 A possible prompt injection forces manual review: test "@AC5 ..." sets `injectionFlagged: true` with amount 145.5 EUR and asserts `{ route: "manual_review", reasons: ["possible prompt injection in the invoice text"] }`.
- [x] @AC6 A decision that failed validation skips the decision-based rules: test "@AC6 ..." uses `{ decision: null, crossCheckErrors: [], injectionFlagged: true, vendorKnown: false }` and asserts `reasons: ["decision failed validation", "possible prompt injection in the invoice text"]` with `route: "manual_review"`, so it would fail if "unknown vendor" were added.
- [x] @AC7 A cross-check error forces manual review and the amount reason is still listed: test "@AC7 ..." uses one cross-check error and amount 900 EUR, and asserts `reasons: ["extracted data does not match the invoice text", "amount above approval threshold (500 EUR)"]` with `route: "manual_review"`.
- [x] @AC8 The agent asking for manual review is honoured: test "@AC8 ..." asserts `assert.deepEqual(policy.decide(input), { route: "manual_review", reasons: ["agent requested manual review"] });` with `category: "Needs_Manual_Review"` and amount 145.5 EUR.
- [x] @AC9 Every applying reason is listed in rule order: test "@AC9 ..." sets injection, one cross-check error, `Needs_Manual_Review`, an unknown vendor and 900 EUR, and asserts all five reasons in rule order with `route: "manual_review"`.
- [x] @AC10 The USD threshold is used for USD amounts: test "@AC10 ..." asserts `decision({ amount: 600, currency: "USD" })` → `{ route: "pending_approval", reasons: ["amount above approval threshold (550 USD)"] }`.
- [x] Task: the types, the class and the file are as specified: they match the task's code block, `InvoiceDecision` is a type-only import from `./decision-validator.ts`, the class is a named export, and the class, the constructor and `decide` each have a `/** */` comment.
- [x] Task: a given thresholds object replaces the defaults: the constructor uses `thresholds ?? DEFAULT_THRESHOLDS`, and @AC3 would fail if the default USD threshold were merged in.

## Decisions
- [x] D1: The threshold is written as `String(threshold)`. The code uses `${String(threshold)}`, and the @AC2/@AC3/@AC4/@AC10 assertions (`500 EUR`, `200000 HUF`, `550 USD`) would fail with a thousands separator or padded decimals.

## Constitution and stack rules
- [x] There is no `any`, no non-null assertion and no non-erasable syntax (it uses a private `#` field and no parameter properties). The file is kebab-case and the export is named, not default.
- [x] The `node:test` tests use `assert` from `node:assert/strict`, and relative imports carry the `.ts` extension.
- [x] This task's decision D1 does not conflict with any earlier task's decision.
