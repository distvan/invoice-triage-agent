# Decisions for TASK-013

D1: `attemptsLeft` is 3 minus the number of attempts counted so far, the current one included: 2 after the first
failed attempt, 1 after the second, 0 after the third. Why: AC4 gives 2 after the first attempt, and the count must
match the "no attempts left" answer that follows the third.

D2: A submission that fails validation leaves both the stored decision and its cross-check errors as they were: after
a cross-check failure (`amount: 10`) followed by a validation failure (`category: "Marketing"`), `close` still returns
the `amount: 10` decision with `["amount 10.00 not found in the invoice text"]`, and `attempts` counts both. Why:
`close` reports "the last validated decision" and "the cross-check errors of that decision", so the two stay together.

D3: After `close(id)` the session id has no open case: both tools answer "unknown session" for it, and `open` with
the same id starts a fresh case with no decision and 0 attempts. Why: `close` "ends the case", and `open` only refuses
an id that has an open case.
