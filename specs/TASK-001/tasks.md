# Tasks for TASK-001

- [ ] 1. Create `tests/category-policy.test.ts` with the tests mapped in `plan.md` (@AC1 to @AC7), importing `CategoryPolicy` from `../src/category-policy.ts`.
- [ ] 2. Create `src/category-policy.ts` with the frozen module-level `ALLOWED_CATEGORIES` list (task order) and the `FALLBACK` constant.
- [ ] 3. Add `export class CategoryPolicy` with `allowed()`, returning the frozen list (@AC1, @AC5).
- [ ] 4. Add `isAllowed(category)` as an exact `includes` check, no trimming or case folding (@AC2).
- [ ] 5. Add `resolve(category)` and `fallback()` (@AC3, @AC4, @AC6, @AC7).
- [ ] 6. Add `/** */` comments to the class and every public method.
- [ ] 7. Check: `node --test`, `tsc` and `biome ci` pass with no errors or warnings.
