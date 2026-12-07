# Spec: TASK-006 Human-in-the-loop review policy

## Context
After the agent's decision has been validated (`DecisionValidator`, TASK-003), cross-checked against the source text
(`SourceCrossCheck`, TASK-004), scanned for injection (`InjectionScanner`, TASK-005) and the vendor looked up
(`VendorRegistry`, TASK-002), the harness decides deterministically how the invoice is routed: filed automatically
(`auto`), held for a person's approval (`pending_approval`), or sent to manual review (`manual_review`). The LLM's own
confidence plays no part.

## User stories
- As a finance controller, I want invoices that are suspicious or failed checks routed to manual review, so that
  nothing doubtful is filed automatically.
- As an approver, I want large amounts and unknown vendors held for my approval, with the reasons listed.
- As an operator, I want clean, small invoices from known vendors filed automatically.

## Behaviour
`new ReviewPolicy(thresholds?)`: the approval threshold per currency code; omitted means
`{ EUR: 500, USD: 550, HUF: 200000 }`. A given object replaces the defaults entirely (AC3: `{ EUR: 500 }` has no USD
threshold).

`decide(input)` evaluates the rules in this order; every applying rule adds its reason (exact text):

| # | Condition | Reason |
|---|---|---|
| 1 | `decision` is `null` | `decision failed validation` |
| 2 | `injectionFlagged` | `possible prompt injection in the invoice text` |
| 3 | `crossCheckErrors` not empty | `extracted data does not match the invoice text` |
| 4 | `decision.category === "Needs_Manual_Review"` | `agent requested manual review` |
| 5 | `vendorKnown` is `false` | `unknown vendor` |
| 6 | currency has a threshold and `amount > threshold` | `amount above approval threshold (<threshold> <currency>)` (format: decisions.md D1) |
| 6 | currency has no threshold | `no approval threshold for currency <currency>` |

Rules 4–6 are skipped when `decision` is `null` (so rule 5 too, see AC6). Equal to the threshold is not above.

Route: `manual_review` if any of rules 1–4 applied; else `pending_approval` if rule 5 or 6 applied; else `auto` with
`reasons: []`.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC8 are the task's criteria; @AC9–@AC10 are edge cases the rules state).

## Edge cases
- Amount equal to the threshold: not above (@AC2).
- `decision: null` with `vendorKnown: false`: no `unknown vendor` reason (@AC6).
- Several manual-review rules at once: all reasons, in rule order (@AC9).
- A manual-review case also lists pending-approval reasons (rules 5, 6) after its own (@AC7, @AC9).
- Each default threshold applies to its own currency (@AC10 for USD).

## Out of scope
Input is built by the harness: a non-null `decision` has passed `DecisionValidator`; thresholds are positive numbers.
No guarding against hostile values.
