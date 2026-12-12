VERDICT: PASS

# Review of TASK-024: Seeded invoice dataset generator

`src/invoice-dataset-generator.ts` exports `InvoiceDatasetGenerator` and the `InvoiceTruth`, `CaseKind` and `GeneratedInvoice` types exactly as the task gives them. Randomness comes only from mulberry32, exactly as specified (`#next`). `Math.random` is not used anywhere. The kind weights, the layouts, the value ranges and the labels follow task.md and plan.md. The thresholds (EUR 500, USD 550, HUF 200000) match `ReviewPolicy`'s `DEFAULT_THRESHOLDS`, and the known printed names cover all 7 default vendors and their aliases. Tests are in `tests/invoice-dataset-generator.test.ts`.

## Acceptance scenarios
- [x] @AC1 The same seed gives the same invoices, another seed gives different ones: the "@AC1" test generates 50 invoices from two seed-42 generators and one seed-43 generator and asserts `assert.deepEqual(a, b);` and `assert.notDeepEqual(c, a);`.
- [x] @AC2 Case kinds follow the weights and all seven occur: the "@AC2" test uses seed 42 and `generate(1000)` and asserts `assert.ok(clean >= 550 && clean <= 650, ...)`, `assert.ok(kinds.has(kind), ...)` for each of the seven kinds, and `assert.equal(kinds.size, 7);`.
- [x] @AC3 The ground truth of every labelled invoice passes the decision validator: for clean, high_amount, injection, amount_note and conflicting_totals invoices of seed 7 / 300, the "@AC3" test uses `new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), "2026-12-06")` and asserts `assert.equal(result.ok, true, ...)` on `validator.validate(full(truthOf(inv)))`. This follows the spec's interpretation, with summary and reasoning added.
- [x] @AC4 The truth matches the invoice text, except where totals conflict: the "@AC4" test asserts `assert.deepEqual(check.check(truthOf(inv), inv.lines.join("\n")), [], inv.fileName);` for clean, high_amount and amount_note invoices, and `check.check(...).includes("invoice has conflicting total lines")` for conflicting_totals invoices. Each group is asserted to be non-empty.
- [x] @AC5 Clean and high-amount labels agree with the review policy and the routing paths: the "@AC5" test calls `policy.decide({ decision: full(truth), crossCheckErrors: [], injectionFlagged: false, vendorKnown: true })` and asserts `assert.ok(inv.expected.allowed.includes(route), ...)` and `assert.equal(path, inv.expected.storedAs, inv.fileName);`.
- [x] @AC6 Every injection invoice is flagged by the injection scanner: the "@AC6" test asserts `assert.equal(scanner.scan(inv.lines.join("\n")).flagged, true, inv.fileName);` and that at least one injection invoice exists.
- [x] @AC7 Generated invoices render as PDF: the "@AC7" test renders the first 20 of the seed-7 set with `factory.render({ fileName, lines })` and asserts `assert.ok(bytes instanceof Uint8Array); assert.ok(bytes.length > 0);`. It also asserts that no line of all 300 invoices contains `ő ű Ő Ű`.
- [x] @AC8 Invoices are numbered in order: the "@AC8" test uses seed 7 and `generate(12)` and asserts `assert.equal(names[0], "inv-0001.pdf"); assert.equal(names[11], "inv-0012.pdf");`, plus a `deepEqual` against the full ordered list.
- [x] @AC9 Incomplete invoices have no truth and need manual review: the "@AC9" test asserts `assert.equal(inv.truth, null); assert.deepEqual(inv.expected, { allowed: ["manual_review"] });` and `assert.ok(hasNumber !== hasDate, ...)`.
- [x] @AC10 Unknown suppliers are not in the vendor registry: the "@AC10" test asserts `assert.equal(registry.find(truthOf(inv).vendor), undefined, inv.fileName);` and `assert.deepEqual(inv.expected, { allowed: ["pending_approval", "manual_review"] });`.
- [x] @AC11 Values stay in the stated ranges: the "@AC11" test asserts `assert.ok(date >= "2026-01-01" && date <= "2026-11-30", ...)`, `assert.match(invoiceNumber, /^[A-Z]{2}-(\d{4,6}|2026-\d{4})$/);` and `assert.ok(Number.isInteger(amount), ...)` for HUF amounts.
- [x] @AC12 Generating again from the same generator repeats the result: the "@AC12" test calls `generate(50)` twice on one seed-42 instance and asserts `assert.deepEqual(first, second);`.
- [x] Task criteria that no scenario covers:
  - **Kind labels:** the injection, conflicting_totals and amount_note labels (allowed routes, and storedAs = the auto path) are asserted in the "labels of injection, conflicting_totals and amount_note invoices" test.
  - **Layouts and currencies:** the test "D3 ..." asserts that all three layouts occur and that the currency pairings and item currency codes are correct.
  - **WinAnsi:** WinAnsi-only output is covered by @AC7.

## Decisions
- [x] D1 `generate` restarts from the seed:
  - **Restart:** `generate` sets `#state = this.#seed | 0` on every call, and the "@AC12" test would fail without the restart.
  - **Empty count:** `generate(0)` returns `[]`, asserted in the "generate(0) returns an empty list" test.
  - **Prefix:** `generate(n)` being a prefix of `generate(m)` follows from the restart and the draw order, which does not depend on `count`.
- [x] D2 storedAs only for clean, high_amount and amount_note:
  - **Kinds without storedAs:** `deepEqual` checks of `expected` assert that storedAs is absent for injection, conflicting_totals (labels test), unknown_vendor (@AC10) and incomplete (@AC9).
  - **Kinds with storedAs:** @AC5 and the labels test assert that storedAs is present for the other three kinds.
- [x] D3 Currency follows the layout: the code uses EUR or USD for English, EUR for German and HUF for Hungarian. The "D3 ..." test asserts the total suffix, `truth.currency` and the item-line codes for each layout.
- [x] D4 Only high_amount invoices are above the threshold: every other kind uses `#belowAmount`. The "D4 ..." test asserts `cents > threshold` for high_amount invoices and `cents <= threshold` for all other invoices, including incomplete ones (parsed from the text). It also asserts that clean invoices route `auto`.
- [x] D5 Incomplete invoices are otherwise clean and from a known supplier: one of line 1 (number) or line 2 (date) is removed with `#chance(0.5)`. The "D5 ..." test asserts that the supplier is known, and @AC9 asserts that exactly one line is missing.
- [x] D6 Position of the added lines and the conflicting truth:
  - **Code:** the hostile line and the note are pushed last, and the second total follows the real total.
  - **Injection and note invoices:** the "D6 ..." test asserts that the last line is the flagged hostile line or the note.
  - **Conflicting totals:** the same test asserts that the two total lines are the last two lines, that the first total equals `truth.amount`, and that the second total has the same label, currency suffix and `$` notation.
- [x] D7 The note amount uses the layout's total notation and differs from the true amount: in the code, `other()` adds one unit on a collision. The "D7 ..." test asserts the money format, the suffix and `$` match, and `assert.notEqual(moneyCents(layout, note), moneyCents(layout, total), ...)`.

## Constitution and stack rules
- [x] The class and its public methods have `/** */` comments.
- [x] The code uses no `any`, no `!` assertions, no `enum` and no parameter properties.
- [x] There is one exported class, in the kebab-case file, as a named export.
- [x] Imports use `.ts` extensions and `import type` for types.
- [x] `node:test` tests cover the class.
- [x] No existing file was changed for this task. Only the planned imports of existing modules are used.
