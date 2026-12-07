VERDICT: PASS

# Review: TASK-001 Allowed categories policy

`src/category-policy.ts` exports `CategoryPolicy` by name (no default export). It is backed by a module-level
`Object.freeze`d list and a `FALLBACK` constant. Every expected value in the scenarios matches the task's own rules,
and no requirement contradicts another.

## Acceptance scenarios
- [x] @AC1 The allowed categories are listed in the fixed order: `allowed()` returns the frozen list in task order. Test `@AC1 allowed() returns the five categories in order` asserts `assert.deepEqual(policy.allowed(), ["Cloud_Infrastructure", "SaaS_Subscriptions", "Office_and_Hardware", "Utilities_and_Telecom", "Needs_Manual_Review"]);`.
- [x] @AC2 Only an exact, case-sensitive match is allowed: `isAllowed` uses `ALLOWED_CATEGORIES.includes(category)`, with no trimming and no case folding. Test `@AC2 isAllowed matches exactly` covers all 5 rows: `assert.equal(policy.isAllowed("Cloud_Infrastructure"), true);`, `assert.equal(policy.isAllowed("Marketing"), false);`, `assert.equal(policy.isAllowed("cloud_infrastructure"), false);`, `assert.equal(policy.isAllowed(" SaaS_Subscriptions"), false);`, `assert.equal(policy.isAllowed(""), false);`.
- [x] @AC3 A category resolves to itself when allowed, otherwise to manual review: `resolve` returns `this.isAllowed(category) ? category : FALLBACK`. Test `@AC3 resolve returns allowed category or fallback` asserts `assert.equal(policy.resolve("SaaS_Subscriptions"), "SaaS_Subscriptions");`, `assert.equal(policy.resolve("Marketing"), "Needs_Manual_Review");` and `assert.equal(policy.resolve("../public"), "Needs_Manual_Review");`.
- [x] @AC4 The fallback category is manual review: `fallback()` returns `FALLBACK`. Test `@AC4 fallback returns Needs_Manual_Review` asserts `assert.equal(policy.fallback(), "Needs_Manual_Review");`.
- [x] @AC5 Changing the returned list does not change the policy: the returned array is frozen. Test `@AC5 modifying allowed() does not change the policy` asserts `assert.throws(() => (list as string[]).push("Marketing"), TypeError);`, then `assert.equal(policy.isAllowed("Marketing"), false);` and `assert.equal(policy.allowed().length, 5);`.
- [x] @AC6 Near-miss categories resolve to manual review: test `@AC6 resolve sends near misses to fallback` asserts `assert.equal(policy.resolve("cloud_infrastructure"), "Needs_Manual_Review");`, `assert.equal(policy.resolve(" SaaS_Subscriptions"), "Needs_Manual_Review");` and `assert.equal(policy.resolve(""), "Needs_Manual_Review");`.
- [x] @AC7 The fallback category resolves to itself: test `@AC7 fallback resolves to itself` asserts `assert.equal(policy.resolve("Needs_Manual_Review"), "Needs_Manual_Review");`.
- [x] Task description (names contain only letters and underscores; named export, no default export): all five literals are letters and underscores only, and the class is exported as `export class CategoryPolicy`.

## Constitution and stack rules
- [x] Strict typing: there is no `any`, no non-null assertion and no non-erasable syntax (no enum, namespace or parameter properties).
- [x] Documentation: the class and all four public methods have `/** */` comments.
- [x] Test-first: `node:test` tests in `tests/category-policy.test.ts` use `node:assert/strict`, and the relative import names the `.ts` file.
- [x] File naming: one class per file, kebab-case file name, named export.

## Decisions
- [x] D1: `allowed()` returns the `Object.freeze`d module constant, and `push` throws a `TypeError` under ES-module strict mode. The test asserts `assert.equal(Object.isFrozen(list), true);` and `assert.throws(() => (list as string[]).push("Marketing"), TypeError);`.
- [x] D2: There is no constructor, so `new CategoryPolicy()` takes no arguments, and all instances share the same module constant. After the push attempt, the test checks a fresh instance with `assert.deepEqual(new CategoryPolicy().allowed(), [...five names])`.
- [x] D3: No method has a throwing path: unknown input gives `false` or `FALLBACK`. The tests call `isAllowed`/`resolve` with `"Marketing"`, `"../public"`, `""` and wrong-case or space-padded input, and would fail if any of these calls threw.
