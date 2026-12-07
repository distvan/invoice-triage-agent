# Tasks for TASK-015

- [ ] 1. Create `tests/run-summary.test.ts` with the `report(...)` helper and the four tests `@AC1`–`@AC4` from `plan.md`.
- [ ] 2. Create `src/run-summary.ts` with the exported class `RunSummary`, the private `#minutesPerInvoice` field and the constructor (default `4`), with `/** */` comments.
- [ ] 3. Implement `format(report)`: the eight parts in order, seconds with `toFixed(1)`, singular `invoice` for exactly 1, saved minutes = `byRoute.auto × minutesPerInvoice`, joined with `" | "`.
- [ ] 4. Run `node --test`, `tsc` and `biome ci`; fix every failure, error and warning.
