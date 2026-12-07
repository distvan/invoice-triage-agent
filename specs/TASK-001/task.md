# TASK-001: Allowed categories policy

## Description
The invoice triage agent may only file an invoice under a closed list of business categories. An LLM can invent
a category (for example "Marketing"); the harness must never trust it. This task adds the single source of truth
for the allowed categories.

A `CategoryPolicy` class in `src/category-policy.ts` (named export, no default export) with:

- `allowed(): readonly string[]` – the allowed categories, in exactly this order:
  `"Cloud_Infrastructure"`, `"SaaS_Subscriptions"`, `"Office_and_Hardware"`, `"Utilities_and_Telecom"`,
  `"Needs_Manual_Review"`. The names are also used as folder names, so they contain only letters and underscores.
- `isAllowed(category: string): boolean` – `true` only for an exact, case-sensitive match with an allowed category.
  Surrounding whitespace is not trimmed: `" SaaS_Subscriptions"` is not allowed.
- `resolve(category: string): string` – returns the category itself when it is allowed, otherwise
  `"Needs_Manual_Review"`.
- `fallback(): string` – returns `"Needs_Manual_Review"`.

The returned list must not let a caller change the policy: modifying the array returned by `allowed()` (or trying to)
does not change what a later `allowed()` or `isAllowed()` call returns.

## Acceptance Criteria
1. `allowed()` returns `["Cloud_Infrastructure", "SaaS_Subscriptions", "Office_and_Hardware", "Utilities_and_Telecom", "Needs_Manual_Review"]` in this order.
2. `isAllowed("Cloud_Infrastructure")` is `true`; `isAllowed("Marketing")` is `false`; `isAllowed("cloud_infrastructure")` is `false`; `isAllowed(" SaaS_Subscriptions")` is `false`; `isAllowed("")` is `false`.
3. `resolve("SaaS_Subscriptions")` returns `"SaaS_Subscriptions"`; `resolve("Marketing")` returns `"Needs_Manual_Review"`; `resolve("../public")` returns `"Needs_Manual_Review"`.
4. `fallback()` returns `"Needs_Manual_Review"`.
5. Pushing `"Marketing"` onto the array returned by `allowed()` (if the array permits it) leaves `isAllowed("Marketing")` `false` and a new `allowed()` call with 5 elements.
