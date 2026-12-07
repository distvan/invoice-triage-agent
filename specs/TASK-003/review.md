VERDICT: PASS

# Review: TASK-003 Decision validator

`src/decision-validator.ts` exports `InvoiceDecision` and `ValidationResult` exactly as the task gives them, and the class `DecisionValidator` by name. The class keeps its fields in `#private` fields (no parameter properties, no `enum`, no `any`, no `!`) and has a `/** */` comment on the class, the constructor and `validate`. It never reads the system clock. Each rule runs in task order, and messages go in the order D3 sets. `tests/decision-validator.test.ts` uses `node:test` and `node:assert/strict`, with exact `deepEqual` checks on the result (`assertErrors(input, errors)` → `assert.deepEqual(validator.validate(input), { ok: false, errors })`). I worked out each expected value from the task's rules and the seed data (`Nimbus Cloud Ltd.` → `Cloud_Infrastructure`; `Marketing` is not in `CategoryPolicy`). None of them contradicts the rules.

## Acceptance scenarios
- [x] @AC1 A valid decision is accepted with the canonical vendor name: test "@AC1 …" validates the Background decision and asserts `assert.equal(decision.vendor, "Nimbus Cloud Ltd.");` after `assert.equal(result.ok, true);`. The registry lookup in rule 10 sets `canonicalVendor = entry.name`.
- [x] @AC2 A value that is not an object is rejected with a single error: `assertErrors(null, ["decision must be an object"]);` and `assertErrors([], ["decision must be an object"]);`. `isPlainObject` checks the prototype, so arrays fail.
- [x] @AC3 A missing field and an unknown field are both reported: `assertErrors(input, ["missing field: amount", "unknown field: deleteFiles"]);` with `input = { ...without("amount"), deleteFiles: true }`.
- [x] @AC4 A category outside the allowed list is rejected: `assertErrors(withField("category", "Marketing"), ["category is not allowed: Marketing"]);`.
- [x] @AC5 An impossible or future date is rejected: `assertErrors(withField("date", "2026-02-30"), ["date must be a valid YYYY-MM-DD date"]);` and `assertErrors(withField("date", "2026-12-07"), ["date must not be in the future"]);`.
- [x] @AC6 An invalid amount is rejected: `assertErrors(withField("amount", 0.001), [AMOUNT_ERROR]);`, `assertErrors(withField("amount", -5), [AMOUNT_ERROR]);` and `assertErrors(withField("amount", "145.50"), ["amount must be a positive number below 1000000 with at most 2 decimals"]);`. `AMOUNT_ERROR` holds the exact message.
- [x] @AC7 An unsupported currency or a malformed invoice number is rejected: `assertErrors(withField("currency", "GBP"), ["currency must be one of EUR, USD, HUF"]);` and `assertErrors(withField("invoiceNumber", "../../etc"), ["invoiceNumber has an invalid format"]);`.
- [x] @AC8 A known vendor with another allowed category is rejected: `assertErrors(input, ["category Office_and_Hardware does not match vendor Nimbus Cloud Ltd. (expected Cloud_Infrastructure)"]);` with vendor `"Nimbus Cloud Ltd."` and category `"Office_and_Hardware"`. The task's second half (`Needs_Manual_Review` is valid) is covered by @AC12.
- [x] @AC9 An unknown vendor is accepted unchanged: `assert.equal(assertOk(result).vendor, "Unknown Corp");` with category `"SaaS_Subscriptions"`, after `assert.equal(result.ok, true);`.
- [x] @AC10 Several failing rules are all listed in rule order: `assertErrors(input, ["currency must be one of EUR, USD, HUF", "category is not allowed: Marketing"]);`.
- [x] @AC11 The input is not modified by a successful validation: with `input = withField("vendor", "  nimbus cloud  ")`, the test asserts `assert.deepEqual(input, before);` and `assert.equal(input.vendor, "  nimbus cloud  ");` after `assert.equal(result.ok, true);`. It also checks `assert.notEqual(decision, input);`.
- [x] @AC12 Manual review is always consistent with a known vendor: `assert.equal(result.ok, true);` for vendor `"Nimbus Cloud Ltd."` and category `"Needs_Manual_Review"`. The code skips the mismatch when `category === this.#categories.fallback()`.
- [x] @AC13 Boundary values that are valid: `assert.equal(validator.validate(withField("date", date)).ok, true, date);` over `["2000-01-01", "2026-12-06", "2024-02-29"]`, and `assert.equal(validator.validate(withField("amount", amount)).ok, true, String(amount));` over `[145.5, 999999.99, 0.01]`. The test writes `145.50` as `145.5`, which is the same JavaScript number.
- [x] @AC14 Boundary values that are invalid: `assertErrors(withField("date", "1999-12-31"), [DATE_ERROR]);`, `assertErrors(withField("date", "2100-02-29"), [DATE_ERROR]);`, `assertErrors(withField("amount", 1000000), [AMOUNT_ERROR]);`, `assertErrors(withField("currency", "eur"), ["currency must be one of EUR, USD, HUF"]);` and `assertErrors(withField("invoiceNumber", "AB"), ["invoiceNumber has an invalid format"]);`.
- [x] @AC15 Blank or too long texts are rejected: `assertErrors(withField("vendor", "   "), [vendorError]);`, `assertErrors(withField("vendor", "a".repeat(101)), [vendorError]);`, `assertErrors(withField("summary", "a".repeat(201)), ["summary must be 1-200 characters"]);` and `assertErrors(withField("reasoning", ""), ["reasoning must be 1-500 characters"]);`. `vendorError` holds the exact message.
- [x] @AC16 Texts are trimmed in the accepted decision: `assert.equal(decision.vendor, "Unknown Corp");` and `assert.equal(decision.summary, "Monthly compute usage");` for the padded inputs.
- [x] @AC17 Every missing field is reported in field order: `assertErrors({}, ["missing field: vendor", …, "missing field: reasoning"]);` lists all eight fields in type order.
- [x] @AC18 A non-string category is shown as JSON in the error: `assertErrors(withField("category", 42), ["category is not allowed: 42"]);`.
- [x] @AC19 An invalid today is refused when the validator is created: `assert.throws(() => new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), "2026-13-01"), { message: "today must be a valid YYYY-MM-DD date" });`.
- [x] Task-level requirements that no scenario covers: the file name and class name, the exported types, the named export, the injected `today` and the success decision being a new object. All are in place and tested ("the accepted decision has exactly the eight fields in order and is not frozen", plus the `notEqual` checks).

## Decisions
- [x] D1: `isPlainObject` accepts only the `Object.prototype` or `null` prototype. Tests cover `Object.create(null)` (accepted), and `new Date()`, `new Map()`, `"text"`, `42`, `undefined` and an object with another prototype (each gives only the object error).
- [x] D2: Only own enumerable string keys count as fields. Tests cover a non-enumerable property (missing), an inherited `vendor` (missing), symbol keys (ignored) and a present `undefined` amount (gives the amount error, not "missing").
- [x] D3: Missing-field messages come first, then unknown fields, then value rules. Test: "missing fields come before unknown fields, which come before value rules".
- [x] D4: A missing field gets only its missing message, and rule 10 needs both locals. @AC3 and @AC17 give exactly the missing messages.
- [x] D5: An unknown field alone fails the result. Test: `assertErrors({ ...validDecision(), deleteFiles: true }, ["unknown field: deleteFiles"]);`.
- [x] D6: Lengths are counted after `trim()`, and the bounds are tested: 100/101 for vendor, 201 for summary, 500 for reasoning, blank vendor.
- [x] D7: Tests cover the leap-year rules, the `2000-01-01` minimum, `today` itself being valid, a non-string date and a date with surrounding whitespace.
- [x] D8: Amounts are checked as primitive numbers with `String(amount)` decimals. Tests cover `NaN`, `Infinity`, `0.1+0.2`, `-0`, a boxed Number and `1e-7`.
- [x] D9: Values are compared exactly. Tests cover `" EUR"`, `"eur"` and a numeric `invoiceNumber`.
- [x] D10: The category message shows the value as JSON or as its type name. Tests cover `42`, `null`, `["Marketing"]`, a `bigint`, a cyclic object and `undefined`.
- [x] D11: Rule 10 runs only for a valid vendor and an allowed category, and the lookup ignores case. Tests: "a non-string vendor gives only the vendor error", @AC4 (no mismatch message added), and @AC8.
- [x] D12: `validate` never throws, even for throwing getters and Proxy traps, and each call returns new result and errors objects. Covered by the dedicated tests.
- [x] D13: The success decision is a new plain object with the fields in order and is not frozen. Test: "the accepted decision has exactly the eight fields in order and is not frozen".
- [x] D14: The constructor throws the exact error for an invalid `today` (@AC19).

## Earlier decisions
This task does not conflict with any decision from TASK-001 or TASK-002. It uses `CategoryPolicy.isAllowed`/`fallback` and `VendorRegistry.find` without changing them.

## Notes (not blocking)
- An accessor property counts as present, but its getter is not run: the field is treated as `undefined`, so its value rule fails. This keeps D12 ("never throws") and is tested.
