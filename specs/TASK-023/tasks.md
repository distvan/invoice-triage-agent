# Tasks: TASK-023

- [ ] 1. In `tests/openworker-decision-provider.test.ts`, add `TASK-023 @AC1`: `localModelTimeouts()` deepEquals `{ requestMs: 600000, generationMs: 900000 }`.
- [ ] 2. In `src/openworker-decision-provider.ts`, add `static localModelTimeouts(): { requestMs: number; generationMs: number }` with its `/** */` comment (plan.md). The @AC1 test passes.
- [ ] 3. In `tests/openworker-decision-provider.test.ts`, add `TASK-023 @AC2`, the source-text check on `src/cli.ts` (plan.md).
- [ ] 4. In `src/cli.ts`, add `inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() }` to the Ollama `setModelProvider` call only. The @AC2 test passes.
- [ ] 5. Run `node --test`, `tsc` and `biome ci`. All tests pass, including the existing ones, with no tsc errors and no Biome warnings.
