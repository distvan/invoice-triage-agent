# Decisions for TASK-001

D1: `allowed()` returns a frozen array: trying to add, remove or replace an element throws a `TypeError` (ES modules
run in strict mode) and the array stays unchanged. Why: the task allows either behaviour ("if the array permits it"),
and failing loudly makes a caller's mistake visible instead of silently ignored.

D2: `CategoryPolicy` is created with `new CategoryPolicy()` (no arguments) and every instance applies the same fixed
list; the list cannot be configured. Why: the task defines one closed list as the single source of truth.

D3: No method throws for any string input; an unknown category is never an error, `isAllowed` answers `false` and
`resolve` returns `"Needs_Manual_Review"`. Why: untrusted LLM output must be routed to manual review, not crash the
harness.
