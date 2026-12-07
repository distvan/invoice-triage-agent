# Tasks for TASK-014

1. [ ] Create `tests/triage-pipeline.test.ts` with the setup helper (temp root, real dependencies, fake clock),
       sample rendering (render once, reuse bytes), the three correct decisions and the fake provider (submit /
       reject / no-op, records calls) as in plan.md.
2. [ ] Add tests @AC1, @AC2, @AC3 (three-sample run, filing and ledger, second run skipped).
3. [ ] Add tests @AC4, @AC5, @AC6 (no decision, rejected agent run, non-PDF file without provider call).
4. [ ] Add tests @AC7 (`FailingRouter` subclass), @AC8 (pre-opened case), @AC9 (ignored files, order),
       @AC10 (empty run, duration 250).
5. [ ] Create `src/triage-pipeline.ts` with the four exported types verbatim from task.md and the class skeleton
       (`#deps`, constructor, documented `run`), plus `messageOf`.
6. [ ] Implement `run()`: start clock, list and filter/sort `incoming/`, per-file try/catch into failed items,
       counts, `byRoute`, `injectionFlagged`, end clock.
7. [ ] Implement `#processFile` steps 1–4: read, hash, skip check, extraction failure path, scan, open/decide/close
       with the agent-failure reason.
8. [ ] Implement steps 5–8: vendor lookup, policy, path building (manual vs. decision values), routing, failed
       result, ledger entry and registry record, processed item.
9. [ ] Run the gate locally in mind: all tests pass, `tsc` clean (no `any`, no `!`, `.ts` import extensions, type-only
       imports except `ProcessedRegistry`), `biome ci` clean, `/** */` on the class, constructor and `run`.
