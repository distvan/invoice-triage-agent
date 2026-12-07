# Spec: TASK-001 Allowed categories policy

## Context
The invoice triage agent files each invoice under a business category, and the category names double as folder
names. An LLM may propose any string (an invented "Marketing", a path such as "../public"); the harness must never
trust it. `CategoryPolicy` is the single source of truth for the closed list of allowed categories and the fallback
used for everything else.

## User stories
- As the triage harness, I want to check an LLM-proposed category against a fixed list, so that invoices are only
  filed under known categories.
- As the triage harness, I want any unknown category resolved to a manual-review category, so that an invented or
  malicious category never becomes a folder name.
- As a maintainer, I want the list to be impossible to change from the outside, so that no caller can widen the
  policy at runtime.

## Public API
`CategoryPolicy` (named export from `src/category-policy.ts`), created with `new CategoryPolicy()` (no arguments):
- `allowed(): readonly string[]`: the five allowed categories, in the fixed order of the task.
- `isAllowed(category: string): boolean`: exact, case-sensitive match, no trimming.
- `resolve(category: string): string`: the category when allowed, otherwise the fallback.
- `fallback(): string`: `"Needs_Manual_Review"`.

## Acceptance criteria
See `acceptance.feature`, scenarios `@AC1` to `@AC5` (task criteria 1 to 5) and `@AC6` to `@AC7` (edge cases).

## Edge cases
- Wrong case, surrounding whitespace and the empty string are not allowed (`@AC2`), and resolve to the fallback
  (`@AC6`).
- Path-like input such as `"../public"` resolves to the fallback (`@AC3`).
- The fallback itself is an allowed category and resolves to itself (`@AC7`).
- The array returned by `allowed()` is frozen; an attempt to modify it throws a `TypeError` and changes nothing
  (see decisions.md D1; `@AC5`).
- Every instance applies the same policy (see decisions.md D2).
- No method throws for any string input; unknown input is never an error (see decisions.md D3).
