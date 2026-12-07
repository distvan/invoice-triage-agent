VERDICT: PASS

# Review: TASK-004 Cross-check extracted data against the source text

`src/source-cross-check.ts` exports `CrossCheckInput` and `SourceCrossCheck` by name. The class and `check` have
`/** */` comments. There is no `any`, no `!` and no non-erasable syntax. `check` adds the four messages in the fixed
order. The prefixes used by the tests (`NO_AMOUNT`, `NO_DATE`, `NO_INVOICE`) leave out the value under test, so only
that value can fail. A line break ends a number, so a prefix cannot change how the tested line is read. I traced each
assertion below through the code by hand.

## Acceptance scenarios
- [x] @AC1 Every value occurs in the text: `assert.deepEqual(crossCheck.check(decision(), AC1_TEXT), []);` uses the exact text and decision. Every rule matches (token `NC-98421`, ISO date, `145.50` → 14550 cents, word `EUR`).
- [x] @AC2 A wrong amount is reported with two decimals: `crossCheck.check(decision({ amount: 10 }), AC1_TEXT)` is asserted equal to `["amount 10.00 not found in the invoice text"]`. `toFixed(2)` gives `10.00`.
- [x] @AC3 A prefix of a longer token is not the invoice number: `decision({ invoiceNumber: "NC-9842" })` with AC1_TEXT is asserted equal to `["invoiceNumber NC-9842 not found in the invoice text"]`. The lookahead `(?![\p{L}0-9])` rejects the `1` that follows.
- [x] @AC4 Amounts with separators and currency symbols match: the cases `{ text: "Total: 1.234,50 €", amount: 1234.5, currency: "EUR" }`, `{ text: "Total: 1 234,50 EUR", amount: 1234.5, currency: "EUR" }` and `{ text: "Összesen: 120 000 Ft", amount: 120000, currency: "HUF" }` are each checked with `assert.deepEqual(result, [], c.text)`. A non-breaking-space variant (line 37) is tested too.
- [x] @AC5 The listed date forms match the date: `"Kelt: 2026. 11. 28."`, `"Date: 28/11/2026"`, `"Date: November 28, 2026"` and `"Date: 28 November 2026"` are each checked with `assert.deepEqual(crossCheck.check(decision({ date: "2026-11-28" }), \`${NO_DATE}${text}\`), [], text)`.
- [x] @AC6 The US date form is not accepted: `"Date: 11/28/2026"` is asserted to give `["date 2026-11-28 not found in the invoice text"]`. The form `MM/DD/YYYY` is not generated.
- [x] @AC7 A text without the currency: `NO_AMOUNT + "Total: 145.50"` with `currency: "USD"` is asserted to give `["currency USD not found in the invoice text"]`.
- [x] @AC8 The dollar sign stands for USD: `"Total: $145.50"` with USD is asserted to give `[]`. The `$` is found by `text.includes("$")`.
- [x] @AC9 Every value wrong gives four mismatches in the fixed order: `decision({ invoiceNumber: "NC-11111", date: "2025-01-31", amount: 99.99, currency: "USD" })` with AC1_TEXT is asserted equal to the four exact messages in order.
- [x] @AC10 The invoice number is matched case-insensitively: `"invoice no: nc-98421"` with `invoiceNumber: "NC-98421"` is asserted to give `[]` (`iu` flags).
- [x] @AC11 An invoice number touching a letter or digit is not found: `"Ref: XNC-98421"`, `"Ref: 7NC-98421"` and `"Ref: NC-98421é"` (plus `"Ref: ÖNC-98421"`) each give `["invoiceNumber NC-98421 not found in the invoice text"]`.
- [x] @AC12 A day below 10 is found with or without a leading zero: the five exact texts with `date: "2026-03-05"` each give `[]`. `dateForms` generates both `05` and `5` for the four allowed forms.
- [x] @AC13 Other date forms do not match: the four `{ text, date, message }` cases from the feature (`"Date: 15.11.2026"`/`"2026-11-05"`, `"Date: 2026. 11. 5."`, `"Date: Nov 5, 2026"`, `"Date: 2026-11-280"`/`"2026-11-28"`) are asserted with `assert.deepEqual(..., [c.message], c.text)`.
- [x] @AC14 Numbers in the text that are read as the amount: `"Total: 145,50 EUR"`/145.5, `"Total: 145,5 EUR"`/145.5, `"Total: 1,234.50 EUR"`/1234.5, `"Paid 145.50 2026-11-28 EUR"`/145.5 and `"Total: 1 2 3 EUR"`/123 each give `assert.deepEqual(result, [], c.text)`.
- [x] @AC15 Number runs that are not the amount: `"Date: 28.11.2026"`/28.11, `"Total: 145.505 EUR"`/145.5 and `"Qty 2 145.50 EUR"`/145.5 are each checked with `assert.ok(result.includes(c.message), c.text)` and their exact messages. This matches "is among the reported ones".
- [x] @AC16 The currency is found as a whole word or a symbol: `"Total: 145.50EUR"`, `"Total: 145.50 eur"`, `"Total: 120000Ft"`, `"Total: 120000 HUF"` and `"Total: 145.50 US$"` (with their amounts and currencies) each give `[]`.
- [x] @AC17 A currency code inside a longer word is not found: `"Total: 145.50 EUROPE"`/EUR and `"Total: 120000 Fts"`/HUF are asserted with `assert.deepEqual(result, [c.message], c.text)`, where the message is `"currency EUR not found in the invoice text"` or `"currency HUF not found in the invoice text"`.
- [x] @AC18 The amount in the message has no thousands separator: `decision({ amount: 1234.5 })` with AC1_TEXT gives `["amount 1234.50 not found in the invoice text"]`.
- [x] Task: "never throws / does not modify inputs": the empty text gives the four messages, and the input is unchanged after `check` (test `@AC9 check does not modify its inputs`). Every task criterion is covered by a scenario above.

## Decisions
- [x] D1: The lookarounds use `[\p{L}0-9]` with the `u` flag. `é`, `Ö`, `X` and `7` next to the token are tested (@AC11). `/` and a space next to the token are tested by `"Ref: NC-984210 / NC-98421"`.
- [x] D2: Codes are matched with `(?<!\p{L})…(?!\p{L})`. `€` and `$` are found anywhere with `includes`. `145.50EUR`, `120000Ft` and `US$` match, while `EUROPE` and `Fts` do not (@AC16, @AC17).
- [x] D3: Date forms are wrapped in `(?<![0-9])…(?![0-9])`. `15.11.2026`/`2026-11-280` give not found, and `"Date:2026-11-28."` matches (tested in @AC5).
- [x] D4: Only the exact forms are generated, with the unpadded day only in the four allowed forms. `"Nov 5, 2026"` and `"2026. 11. 5."` are rejected (@AC13).
- [x] D5: Runs are matched with one separator between digit groups, and the rest of a run after its decimals is read as a new number. `1 2 3` gives 123, `28.11.2026` gives no 28.11, `Qty 2 145.50` gives 2145.5, and `-145.50` matches (@AC14, @AC15).
- [x] D6: The amount is written with `toFixed(2)` (no thousands separator), and the other values are shown as in the decision (@AC18, @AC9).

## Constitution and stack rules
- [x] One exported class in a kebab-case file, named exports, `.ts` relative imports, `import type` for the type.
- [x] `/** */` on the exported class and its public method. Strict typing, no `any`, no `!`, erasable syntax only.
- [x] `node:test` and `node:assert/strict` unit tests exist for the class.
