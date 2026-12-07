# Tasks for TASK-012

- [ ] 1. Create `tests/audit-ledger.test.ts` with helpers: `withDir`, `NIMBUS` entry, `entry(overrides)`, `lines`, `parseCsv`.
- [ ] 2. Write tests @AC1–@AC6 (task criteria) as listed in `plan.md`.
- [ ] 3. Write edge-case tests @AC7–@AC10.
- [ ] 4. Create `src/audit-ledger.ts`: export type `LedgerEntry` (exact fields from the task) and class `AuditLedger` with docblocks; constructor stores the directory in `#directory`.
- [ ] 5. Implement `#cell`: formula prefix for `= + - @ \t \r`, then RFC 4180 quoting for `, " \r \n`.
- [ ] 6. Implement `append`: `mkdir` recursive, ENOENT check on the CSV, build the 12 values (amount `toFixed(2)` or empty, reasons joined with `"; "`), one `appendFile` for header (if new) + row, one `appendFile` for the JSONL line.
- [ ] 7. Run `node --test`, `tsc`, `biome ci`; fix every finding (no `any`, no `!`, `.ts` import extensions).
