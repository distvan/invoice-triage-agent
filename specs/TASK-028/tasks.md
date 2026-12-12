# TASK-028 Tasks

1. [ ] In `tests/invoice-dataset-generator.test.ts`, rename the old `@AC<n>` / `D<n>` test titles to
   `TASK-024 AC<n>` / `TASK-024 D<n>` (plan.md, "Title clash").
2. [ ] Delete the old tests TASK-024 AC2, TASK-024 AC6 and "labels of injection, conflicting_totals and amount_note
   invoices".
3. [ ] Update the kind lists of TASK-024 AC3, AC4 and AC5, and the assertions of TASK-024 D4 and D6, as plan.md says.
4. [ ] Add `big` (seed 42, 1000), `levenshtein`, `KNOWN_NAMES` and the new tests @AC1–@AC12, D1, D2, D3 (plan.md
   table).
5. [ ] In `src/invoice-dataset-generator.ts`, extend `CaseKind`, add `group` to `GeneratedInvoice`, and add
   `KIND_GROUP`.
6. [ ] Replace `KIND_WEIGHTS` with the new weights; set the `#kind()` fallback to `"hidden_text"`.
7. [ ] Remove the at-threshold branch from `#belowAmount`; pick the `threshold_exact` amount as the threshold.
8. [ ] Append the 4 unflagged lines to `HOSTILE_LINES`.
9. [ ] Add `#lookalike`, `#swapTarget` and `#hide`, and the `lookalike_vendor` branch in `#supplier`.
10. [ ] Rewrite the `#invoice` switch for all 11 kinds with the expected outcomes from plan.md, and set `group` on
    every result.
11. [ ] Update the `/** */` comments.
12. [ ] Run `node --test`, `tsc` and `biome ci` and fix everything they report.
