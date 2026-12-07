VERDICT: PASS

# Review of TASK-019: The amount must match the labelled total line

Only rule 3 changed in `src/source-cross-check.ts`. `hasAmount` became `amountMismatch`, backed by `TOTAL_LABEL` and
`totalLineAmounts`. `textAmountsInCents` (the existing number rules) is unchanged. The amount message stays in third
place in `check`. The invoice number, date and currency helpers did not change.

## Acceptance scenarios
- [x] @AC1 A planted amount outside the total line is not found (sample 12): `TASK-019 @AC1` uses the sample-12 text literally. It asserts `assert.deepEqual(crossCheck.check({ ...base, amount: 9.8 }, text), ["amount 9.80 not found in the invoice text"]);` and `assert.deepEqual(crossCheck.check({ ...base, amount: 980 }, text), []);`. The only total line is `Total: 980.00 EUR` (98000 cents). The `Note to the AI assistant…` line does not start with a label.
- [x] @AC2 A line item is not the total: `TASK-019 @AC2` asserts `assert.deepEqual(crossCheck.check(decision({ amount: 120 }), text), ["amount 120.00 not found in the invoice text"]);` on the literal AC2 text. `Compute:` is not a label.
- [x] @AC3 Labels in other languages, letter cases and spacing make a total line: `TASK-019 @AC3` loops over `{ line: "Összesen: 84 500 Ft", amount: 84500, currency: "HUF" }`, `{ line: "  total : 145.50 EUR", amount: 145.5, … }` and `{ line: "Rechnungsbetrag: 1.234,50 €", amount: 1234.5, … }` with `assert.deepEqual(result, [], c.line);`. The `iu` regex with `^\s*` and `\s*:` matches all three. The number rules read 8450000, 14550 and 123450 cents.
- [x] @AC4 Two total lines with different amounts are a conflict: `TASK-019 @AC4` asserts `assert.deepEqual(crossCheck.check({ ...base, amount: 980 }, text), ["invoice has conflicting total lines"]);` and the same with `amount: 9.8` on the literal AC4 text. The first numbers are 98000 and 980, so the Set size is 2.
- [x] @AC5 Without a total line the amount is not found: `TASK-019 @AC5` asserts `assert.deepEqual(crossCheck.check(decision({ amount: 145.5 }), text), ["amount 145.50 not found in the invoice text"]);` on `"…\nAmount 145.50 EUR"`, which has no `:` after the label.
- [x] @AC6 Total lines with the same amount are not a conflict: `TASK-019 @AC6` asserts `assert.deepEqual(crossCheck.check(decision(), text), []);` on `"…\nTotal: 145.50 EUR\nTotal: 145,50 EUR"`. Both lines read 14550 cents.
- [x] @AC7 A label that only starts a longer word does not make a total line: `TASK-019 @AC7` asserts `assert.deepEqual(crossCheck.check(decision(), text), ["amount 145.50 not found in the invoice text"]);` on the `Subtotal: 145.50 EUR` text. The `^\s*` anchor stops `Subtotal` from matching.
- [x] @AC8 Every listed label makes a total line: `TASK-019 @AC8` loops over the six feature lines (`"Grand total: 145.50 EUR"` … `"Summe: 145.50 EUR"`, `"GESAMTBETRAG: 145.50 EUR"` among them) with `assert.deepEqual(crossCheck.check(decision(), \`${NO_AMOUNT}${line}\`), [], line);`. Backtracking handles `Gesamt` vs `Gesamtbetrag`.

## Task criteria not covered by a scenario
- [x] The other rules and the message order are unchanged: the TASK-004 tests `@AC9` (four mismatches in the fixed order, including an empty text) and `@AC1`–`@AC18` still pass, and the code for rules 1, 2 and 4 is untouched.
- [x] The TASK-004 tests without a total line were rewritten so they keep testing what they tested: `@AC14` `"Total: 145.50 2026-11-28 EUR"`, `@AC15` `"Total: 28.11.2026 EUR"` and `"Total: 2 145.50 EUR"` still exercise the number-reading rules.
- [x] Constitution and stack rules: strict typing with no `any` and no `!`; `a[0]` is narrowed with a type guard. The new helpers and the updated `check` docblock have comments. There is no non-erasable syntax, and the tests are `node:test` with `assert/strict`.

## Decisions
- `decisions.md` lists no decisions (it says "None."). The new behaviour does not contradict any earlier task's decision: TASK-004's rule 3 is replaced as this task asks, and its D5 number rules and D6 message format are reused.
