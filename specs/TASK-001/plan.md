# Plan: TASK-001 Allowed categories policy

## Files
- Create `src/category-policy.ts`: `export class CategoryPolicy` (named export, no default export).
- Create `tests/category-policy.test.ts`: `node:test` unit tests.
- Nothing else changes (`package.json`, `tsconfig.json`, `biome.json` are protected and already set up).

## Design (`src/category-policy.ts`)
Module-level constant, frozen once, shared by all instances (D1, D2):

```ts
const ALLOWED_CATEGORIES: readonly string[] = Object.freeze([
  "Cloud_Infrastructure",
  "SaaS_Subscriptions",
  "Office_and_Hardware",
  "Utilities_and_Telecom",
  "Needs_Manual_Review",
]);
const FALLBACK = "Needs_Manual_Review";
```

```ts
/** The closed list of business categories an invoice may be filed under. */
export class CategoryPolicy {
  /** Returns the allowed categories, in fixed order, as a frozen array. */
  allowed(): readonly string[]          // returns ALLOWED_CATEGORIES
  /** Whether the category exactly (case-sensitive, untrimmed) matches an allowed one. */
  isAllowed(category: string): boolean  // ALLOWED_CATEGORIES.includes(category)
  /** Returns the category when allowed, otherwise the fallback. */
  resolve(category: string): string     // this.isAllowed(category) ? category : FALLBACK
  /** Returns the fallback category, "Needs_Manual_Review". */
  fallback(): string                    // FALLBACK
}
```

- Instance methods, no constructor (implicit no-arg). No `enum`, no `any`, no non-null assertion.
- `/** */` comment on the class and each public method.
- No input validation, no trimming, no case folding (D3).

## Testing approach (`tests/category-policy.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import { CategoryPolicy } from "../src/category-policy.ts"`. Every quoted value of `acceptance.feature` appears
literally in the tests, including `" SaaS_Subscriptions"` (leading space) and `""`.

| Scenario | Test |
|---|---|
| @AC1 | `allowed() returns the five categories in order`: `assert.deepEqual(policy.allowed(), [...5 names])`. |
| @AC2 | `isAllowed matches exactly`: `true` for `"Cloud_Infrastructure"`; `false` for `"Marketing"`, `"cloud_infrastructure"`, `" SaaS_Subscriptions"`, `""`. |
| @AC3 | `resolve returns allowed category or fallback`: `"SaaS_Subscriptions"` → itself; `"Marketing"`, `"../public"` → `"Needs_Manual_Review"`. |
| @AC4 | `fallback returns Needs_Manual_Review`. |
| @AC5 | `modifying allowed() does not change the policy`: `const list = policy.allowed()`; `assert.throws(() => (list as string[]).push("Marketing"), TypeError)`; then `assert.equal(policy.isAllowed("Marketing"), false)`, `assert.equal(policy.allowed().length, 5)`; also check `Object.isFrozen(list)` is `true`. |
| @AC6 | `resolve sends near misses to fallback`: `"cloud_infrastructure"`, `" SaaS_Subscriptions"`, `""` → `"Needs_Manual_Review"`. |
| @AC7 | `fallback resolves to itself`: `resolve("Needs_Manual_Review")` → `"Needs_Manual_Review"`; also `isAllowed(policy.fallback())` is `true`. |

Optional extra (D2): a second `new CategoryPolicy()` returns a deep-equal `allowed()` after the @AC5 push attempt.

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci` must all pass.
