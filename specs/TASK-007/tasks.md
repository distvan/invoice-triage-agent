# Tasks: TASK-007 Safe routing path builder

1. [ ] Create `tests/routing-path-builder.test.ts` with the imports, the shared `builder` and the `input(...)` helper
       from plan.md.
2. [ ] Add the `sanitizeSegment` tests: @AC3, @AC10 (and the 60 → 40 length check of @AC4).
3. [ ] Create `src/routing-path-builder.ts` with the `RoutingInput` type, the class, the `#categories` field, the
       constructor and `static sanitizeSegment` (steps 1–5 of plan.md), each with a `/** */` comment.
4. [ ] Add the auto-route tests: @AC1, @AC2, @AC4, @AC7, @AC8, @AC9, @AC15, @AC16.
5. [ ] Implement `build` for `"auto"` (checks in the order missing → category → date) and the `#fileName` helper.
6. [ ] Add the pending-route tests: @AC5, @AC11, @AC12, @AC13, @AC14.
7. [ ] Implement `build` for `"pending_approval"` (missing → date; category not read).
8. [ ] Add the manual-review tests: @AC6, @AC17, @AC18 (including the 80-character stem).
9. [ ] Implement `build` for `"manual_review"` (stem before the last `.`, sanitised with 80; never throws).
10. [ ] Add the path-guarantee test @AC19 over all three routes.
11. [ ] Check: no `any`, no `!`, no `enum`/parameter properties, `.ts` extensions on relative imports, type-only imports
        written `import type`; run `node --test`, `tsc` and `biome ci` clean.
