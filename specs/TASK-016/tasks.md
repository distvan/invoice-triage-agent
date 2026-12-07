# Tasks for TASK-016

1. [ ] Create `.env.example` (comment that `.env` is never committed, `ANTHROPIC_API_KEY=`, `ANTHROPIC_MODEL=`).
2. [ ] Create `tests/openworker-decision-provider.test.ts` with the shared setup, fake harness/agent/session and the
       tests @AC1–@AC9 from plan.md (they fail until step 3–5).
3. [ ] Create `src/openworker-decision-provider.ts` with the four exported types (verbatim from the task) and
       `static agentDefinition` (instructions copied verbatim) → @AC1 passes.
4. [ ] Add constructor and `start()` with wrapped tools (session id → case id, `"unknown"` fallback) → @AC2, @AC4 pass.
5. [ ] Add `decide()` (not-started check, session mapping, `finally` removal, status message) → @AC3, @AC5, @AC6,
       @AC8, @AC9 pass.
6. [ ] Create `src/cli.ts` per plan.md (args, `--samples`, env check with exit code 2, harness start/setModelProvider,
       components, pipeline run, item lines, summary, `shutdown()` in `finally`).
7. [ ] Run `node --test`, `tsc` and `biome ci`; fix every error and warning (no `any`, no `!`, docblocks present).
