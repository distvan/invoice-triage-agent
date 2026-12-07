# Tasks for TASK-013

- [ ] 1. Create `tests/triage-toolset.test.ts` with the setup, constants (`TEXT`, `VALID`, `NOTICE`) and helpers
      (`tool`, `read`, `submit`) from plan.md.
- [ ] 2. Add the tests for @AC1 (namespace, two tool keys, both schemas, descriptions).
- [ ] 3. Add the tests for @AC2, @AC7, @AC10, @AC11, @AC12 (reading, unknown session, open/close lifecycle).
- [ ] 4. Add the tests for @AC3, @AC4, @AC5, @AC6, @AC8, @AC9 (submit flow, attempts, stored decision).
- [ ] 5. Create `src/triage-toolset.ts`: the three exported types, the private `Case` type, `MAX_ATTEMPTS`, `NOTICE`,
      the class with its private fields and constructor, `namespace()`.
- [ ] 6. Implement `open` and `close` (error messages, delete on close, copy of the error list).
- [ ] 7. Implement `#readInvoice` and the `read_invoice` definition.
- [ ] 8. Implement `#submitDecision` in the plan's step order and the `submit_decision` definition with its schema.
- [ ] 9. Add `/** */` comments to the class and every public method; check no `any`, no `!`, no parameter properties.
- [ ] 10. Run the gate: `node --test`, `tsc`, `biome ci`; all green, every quoted value of `acceptance.feature`
       occurs in the test file.
