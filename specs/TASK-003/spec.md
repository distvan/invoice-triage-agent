# Spec: TASK-003 Decision validator (LLM output guardrail)

## Context
The agent returns its decision about an invoice as a JSON object. Before any file is touched, the harness validates
it strictly with `DecisionValidator`. A rejected decision goes back to the LLM with the full error list so it can
correct itself; it is never acted on. The validator builds on `CategoryPolicy` (TASK-001) and `VendorRegistry`
(TASK-002), both unchanged.

## User stories
- As the harness, I want every LLM decision checked against a strict schema, so that a wrong shape, an invented
  category, or a hallucinated date or amount never reaches the file system.
- As the LLM agent, I want all the problems of my decision listed at once, with exact messages, so that I can fix them
  in one retry.
- As the operator, I want a known vendor filed under its canonical name, and a category that contradicts the vendor
  master data rejected, so that the filing stays consistent.

## Behaviour
Public API, `src/decision-validator.ts`:
- `export type InvoiceDecision` and `export type ValidationResult`, exactly as in the task.
- `new DecisionValidator(categories: CategoryPolicy, vendors: VendorRegistry, today: string)`; an invalid `today`
  throws (decisions.md D14). The system clock is never read.
- `validate(input: unknown): ValidationResult`: applies rules 1–10 of the task, in that order, with the task's exact
  messages; every failing rule adds its message. Rule 1 failing gives that single error and nothing else.
- Success: `{ ok: true, decision }`, where `decision` is a new object with `vendor` replaced by the registry's
  canonical name when known, and `vendor`, `summary`, `reasoning` trimmed (D13). The input is never modified.
- Failure: `{ ok: false, errors }`, the messages in the order of D3.

Interpretations of the rules: see decisions.md D1–D13 (plain object D1, field presence D2, error order D3, skipped
rules for missing fields D4, unknown fields D5, lengths D6, dates D7, amounts D8, currency and invoice number D9,
category message D10, vendor–category rule D11, never throws D12).

## Acceptance criteria
Criteria 1–11 are the task's acceptance criteria; 12–19 cover edge cases. Each is a tagged scenario in
`acceptance.feature` (`@AC1` … `@AC19`):

1. Valid decision accepted, vendor canonicalised to `"Nimbus Cloud Ltd."`.
2. `null` and `[]` give exactly `["decision must be an object"]`.
3. Missing `amount` plus extra `deleteFiles` gives exactly the missing and unknown field errors.
4. Category `"Marketing"` rejected.
5. Impossible date and future date rejected with their messages.
6. Amounts `0.001`, `-5`, `"145.50"` rejected.
7. Currency `"GBP"` and invoice number `"../../etc"` rejected.
8. Known vendor with another allowed category rejected with the mismatch message.
9. Unknown vendor accepted, name kept.
10. Currency and category errors both listed, currency first.
11. Input unchanged after a successful validation.
12. `"Needs_Manual_Review"` is accepted for a known vendor.
13. Valid boundaries: dates `"2000-01-01"`, today, `"2024-02-29"`; amounts `145.50`, `999999.99`, `0.01`.
14. Invalid boundaries: dates `"1999-12-31"`, `"2100-02-29"`; amount `1000000`; currency `"eur"`; invoice number `"AB"`.
15. Blank or too long `vendor`, too long `summary`, empty `reasoning` rejected.
16. Texts trimmed in the accepted decision.
17. An empty object lists all eight missing fields in field order.
18. A non-string category is shown as JSON in the error (`42`).
19. An invalid `today` makes the constructor throw.

## Edge cases
- Inputs that are not plain objects (`new Date()`, a string, a number, `undefined`) → only the rule 1 error (D1).
- A field present with `undefined` → its value rule fails, not "missing" (D2).
- Unknown field with every required field valid → still `ok: false` (D5).
- Vendor of a non-string type → vendor error; rule 10 skipped (D11).
- `amount` `0.30000000000000004`, `NaN`, `Infinity`, `-0` → amount error (D8).
- Category `" Cloud_Infrastructure"` (leading space) → not allowed, shown verbatim (D10).

## Out of scope
- Review policy for unknown vendors (later task), file handling, calling the LLM.
- Changes to `CategoryPolicy`, `VendorRegistry` or any configuration file.
