# TASK-024: Implementation checklist

1. [ ] Create `tests/invoice-dataset-generator.test.ts` with the tests @AC1–@AC12 from plan.md, "Testing approach".
   Import from `../src/invoice-dataset-generator.ts` and from the existing `src/*.ts` modules.
2. [ ] Create `src/invoice-dataset-generator.ts`:
   - The exported types `InvoiceTruth`, `CaseKind` and `GeneratedInvoice`, exactly as in the task.
   - The class skeleton with `/** */` comments.
3. [ ] Implement mulberry32 `#next`, `#int`, `#pick` and `#chance`. `generate` resets the state from the seed (D1).
4. [ ] Add the data constants: thresholds, known printed-name groups, unknown vendors, descriptions per category, and
   the hostile lines.
5. [ ] Implement the value drawing in the fixed order: kind (weights), layout, currency, supplier (truth via
   `registry.find`), date, invoice number, amount (below threshold with 2% exactly at it, or high), and the item split.
6. [ ] Implement the formatting helpers (`en`, `de`, `hu`, `money`), the date, number, item and total lines, and line
   assembly.
7. [ ] Implement the kind-specific extras and the `expected` labels through `RoutingPathBuilder.build` (plan.md table;
   D2, D5–D7).
8. [ ] Run `node --test`, `tsc` and `biome ci`, and fix until all pass. Make no change to existing files or to the QA
   configuration.
