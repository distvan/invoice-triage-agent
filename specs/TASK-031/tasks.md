# TASK-031 Tasks

1. [ ] Tests for `upperBound95`: @AC1 (four values to 6 decimals) and @AC6 (n = 0 → 0).
2. [ ] Implement `static upperBound95` with the log-space `binomCdf` and 60-step bisection. Remove `exactUpper`.
   Wire it into `safety.exactUpper95` and `byGroup[*].exactUpper95` with the real error counts.
3. [ ] Tests for @AC2, @AC7, @AC8 (safety line in singular and plural, group row with 1 error).
4. [ ] Make the safety line in `format` singular or plural.
5. [ ] Tests for @AC3 and @AC9 (breakdown counts, category rate over correct + wrong, `First submission` row).
   Update the existing `// @AC16` test for the category total 0 and missing 1.
6. [ ] Add the `CategoryCounts` type and `categoryBreakdown` to `ScaleReport`, plus `#categoryClass`. Compute the
   category rate from the breakdown. Switch `#rates` to a total per field.
7. [ ] Tests for @AC4 and @AC10 (`conflicting_totals` left out of the amount accuracy and `errorFate.amount`).
8. [ ] Skip the amount field for `conflicting_totals` entries in the accuracy counts, totals and errorFate.
9. [ ] Test for @AC5 (category header, between the accuracy and error-fate tables).
10. [ ] Add the category table to `format` (decisions.md D2) and update the doc comments.
11. [ ] Run `node --test`, `tsc` and `biome ci`. All existing tests pass.
