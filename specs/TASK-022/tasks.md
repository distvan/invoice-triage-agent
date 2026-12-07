# Tasks: TASK-022

- [ ] 1. In `tests/openworker-decision-provider.test.ts`, add the tests `TASK-022 @AC1`, `@AC2`, `@AC3` and `@AC5`
      (agent definition and start with or without a provider), as listed in plan.md.
- [ ] 2. In `src/openworker-decision-provider.ts`, add the optional `provider` (default `"Anthropic"`) to
      `agentDefinition` and the constructor (`#provider` field), and pass it in `start()`. Update the docblocks.
      The tests from step 1 and the existing tests pass.
- [ ] 3. Add the test `TASK-022 @AC4` for `.env.example`.
- [ ] 4. Update `.env.example` to the content in plan.md. The test from step 3 and the existing `.env.example` test pass.
- [ ] 5. In `src/cli.ts`, choose the provider from `MODEL_PROVIDER` (anthropic, ollama or an error), check
      `OLLAMA_MODEL`, and register the Ollama provider with `OLLAMA_BASE_URL` or the default. Print the line
      `Model: <name> / <id>` before `Harness.start`, and pass `providerName` to the provider (decisions.md D1–D4).
- [ ] 6. Run `node --test`, `tsc` and `biome ci`. All three are clean.
