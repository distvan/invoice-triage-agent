# Tasks for TASK-019

1. [ ] In `tests/source-cross-check.test.ts`, rewrite the three TASK-004 cases listed in `plan.md` (`@AC14` "Paid…",
   `@AC15` "Date: 28.11.2026" and "Qty 2…") so the amount is on a `Total:` line.
2. [ ] Add the tests `TASK-019 @AC1` … `TASK-019 @AC8` from the table in `plan.md`, with the task's texts written
   literally. Run `node --test tests/source-cross-check.test.ts`: `@AC1` (9.8), `@AC2`, `@AC4`, `@AC7` fail against
   the old code.
3. [ ] In `src/source-cross-check.ts`, add the `TOTAL_LABEL` regex and `totalLineAmounts(text)` (plan step 2–3).
4. [ ] Replace `hasAmount` with `amountMismatch(amount, text)` (conflict first, then lookup on total lines, then the
   not-found message) and use it in `check` at the same position (plan steps 4–5).
5. [ ] Update the helper comments and the `check` docblock (plan step 6).
6. [ ] Run the whole suite `node --test`, then `tsc` and `biome ci`; all pass, including the toolset, provider,
   pipeline and sample-factory tests.
