# Decisions for TASK-003

D1: A "plain object" is a non-null object whose prototype is `Object.prototype` or `null` (so `Object.create(null)` is
accepted); arrays, class instances such as `new Date()` or `new Map()`, functions and every primitive give only
`"decision must be an object"`. Why: the input stands for parsed JSON, and JSON objects are exactly these.

D2: The fields of the input are its own enumerable string keys; inherited properties and symbol keys are ignored (neither
a field nor an unknown field). A key that is present with the value `undefined` counts as present and fails its own
value rule instead of giving `"missing field: ..."`. Why: presence is a property of the key, and JSON never produces
`undefined`, so this is the simplest rule that never throws.

D3: The error list contains all `"missing field: ..."` messages first (in the field order of the type), then all
`"unknown field: ..."` messages (in the input's key order), then the value-rule messages in rule order 3–10
(`summary` before `reasoning`). Why: the task orders the rules and states the field order only for missing fields.

D4: A missing field gets only its `"missing field: <name>"` message; its value rule is skipped, and rule 10 is skipped
when `vendor` or `category` is missing. Why: one problem should give one message, which AC3's expected errors imply.

D5: An unknown field makes the result fail even when every required field is valid. Why: the task lists it as an error
and the strict guardrail must not let unexpected instructions (e.g. `deleteFiles`) through.

D6: Lengths of `vendor`, `summary` and `reasoning` are counted as JavaScript string length (UTF-16 code units) after
trimming with the standard JavaScript `trim()` (Unicode whitespace and line terminators). A non-string value fails the
rule with its normal message. Why: the task gives character limits without a unit, and this is the language's own
measure.

D7: `date` must match exactly four ASCII digits, `-`, two digits, `-`, two digits, with no surrounding whitespace; the
Gregorian leap-year rules apply (`"2024-02-29"` valid, `"2100-02-29"` invalid); `"2000-01-01"` itself is valid, and a
date equal to `today` is not in the future. A non-string `date` gives `"date must be a valid YYYY-MM-DD date"`, and the
future check is made only for a date that passed the validity check. Why: the task requires a real calendar date and
"after today" excludes today.

D8: `amount` must be a primitive `number` (a numeric string or a boxed `Number` fails); "at most 2 decimal places" is
judged on the number as JavaScript writes it (`String(amount)`), so `145.5`, `145.50` and `0.29` pass while
`0.30000000000000004` and `1e-7` fail. `-0` fails (not greater than 0). Why: the decision must hold a value that can be
filed as a money amount exactly as shown.

D9: `currency` and `invoiceNumber` are compared exactly as given: no trimming and no case folding (`"eur"` and
`" EUR"` fail). A non-string value fails with the rule's normal message. Why: the task lists exact values and an
anchored pattern.

D10: `category` is checked exactly as given (case-sensitive, untrimmed, as TASK-001's `isAllowed`). In
`"category is not allowed: <value>"` a string value is shown verbatim (not quoted, not truncated); a non-string value
is shown as JSON (`42`, `null`, `true`, `["Marketing"]`), and a value JSON cannot show (`undefined`, a `bigint`, a
cyclic object) is shown as its JavaScript type name (`undefined`, `bigint`, `object`). Why: the message goes back to
the LLM, which needs to see what it sent, and `validate` must never throw.

D11: Rule 10 is checked only when `vendor` passes rule 3 and `category` passes rule 8; the vendor is looked up in the
registry as TASK-002 does (case and whitespace ignored), and the message shows the category exactly as given and the
registry's canonical name and expected category. Why: the task conditions rule 10 on a known vendor and an allowed
category.

D12: `validate` never throws for any input; every call returns a new result object and, on failure, a new `errors`
array. Why: untrusted LLM output must not crash the harness (as TASK-001 D3 and TASK-002 D6).

D13: On success the returned `decision` is a new, plain, non-frozen object with exactly the eight fields in the field
order of the type; `date`, `amount`, `currency`, `invoiceNumber` and `category` are copied unchanged. Why: the task
only asks for a new object, and the caller owns this result (unlike shared master data).

D14: The constructor throws `Error("today must be a valid YYYY-MM-DD date")` when `today` fails the date validity rule
of D7 (format, real calendar date, not before `"2000-01-01"`). It does not otherwise check its arguments. Why: a wrong
`today` is a programming error of the harness, not untrusted input, and would silently break the future-date rule.
