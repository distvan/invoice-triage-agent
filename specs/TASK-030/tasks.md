# Tasks for TASK-030

1. [ ] In `tests/source-cross-check.test.ts`, add the tests `TASK-030 @AC1`, `@AC2`, `@AC3`, `@AC4`, `@AC7` and
   `@AC8` as in plan.md (import `VendorRegistry` for @AC7). Leave the existing tests unchanged.
2. [ ] In `tests/triage-toolset.test.ts`, add the test `TASK-030 @AC6`.
3. [ ] In `src/source-cross-check.ts`:
   - add `vendor?: string` to `CrossCheckInput`;
   - import `VendorRegistry`;
   - add the `#vendors` field and the constructor with the default `VendorRegistry.defaults()`, with a docblock.
4. [ ] Add `hasVendorName` (trimmed name, whitespace runs → `\s+`, escaped parts, letter/digit boundary, flags `iu`).
5. [ ] In `check`, run the vendor rule first when `vendor` is given (candidates: the given name, then the registry
   entry's name and aliases). Update the docblock to the new order.
6. [ ] Confirm that `src/triage-toolset.ts` passes the validated decision unchanged (no edit needed).
7. [ ] Run `node --test`, `tsc` and `biome ci`. All existing tests pass unchanged (@AC5).
