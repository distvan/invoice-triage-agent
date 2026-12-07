VERDICT: PASS

# Review: TASK-022 Choose the model provider: Anthropic or a local Ollama model

## Acceptance scenarios
- [x] @AC1 The agent definition defaults to Anthropic: `agentDefinition(modelId, provider = "Anthropic")` sets `defaultModel: { provider, name: modelId }`; test `TASK-022 @AC1 ...` asserts `assert.deepEqual(definition.defaultModel, { provider: "Anthropic", name: "llama3.2" });` on `agentDefinition("llama3.2")`.
- [x] @AC2 The agent definition for Ollama differs only in the provider: test `TASK-022 @AC2 ...` asserts `assert.deepEqual(ollama.defaultModel, { provider: "Ollama", name: "llama3.2" });` and `assert.deepEqual({ ...ollama, defaultModel: anthropic.defaultModel }, anthropic);`, so any other difference would fail.
- [x] @AC3 A provider created for Ollama starts an Ollama agent: the constructor stores `#provider` and `start()` calls `agentDefinition(this.#modelId, this.#provider)`; test `TASK-022 @AC3 ...` builds `new OpenWorkerDecisionProvider(fake.harness, toolset, "llama3.2", "Ollama")` and asserts `assert.deepEqual(fake.agents[0]?.defaultModel, { provider: "Ollama", name: "llama3.2" });`.
- [x] @AC4 The example environment file lists the provider settings without secrets: `.env.example` has `MODEL_PROVIDER=`, `OLLAMA_BASE_URL=`, `OLLAMA_MODEL=`, an empty `ANTHROPIC_API_KEY=` and the required comment; test `TASK-022 @AC4 ...` asserts `assert.ok(lines.includes("MODEL_PROVIDER="));`, `assert.ok(lines.includes("OLLAMA_BASE_URL="));`, `assert.ok(lines.includes("OLLAMA_MODEL="));`, `assert.ok(lines.includes("ANTHROPIC_API_KEY="));` and that no `ANTHROPIC_API_KEY=` line carries a value.
- [x] @AC5 A provider created without a provider name starts an Anthropic agent: test `TASK-022 @AC5 ...` uses the three-argument `setup()` provider and asserts `assert.equal(fake.agents[0]?.defaultModel.provider, "Anthropic");`.
- [x] Task item 2 (CLI, which no scenario covers; the task scope says tsc checks it and tests do not): `src/cli.ts` reads `MODEL_PROVIDER` (empty or unset means anthropic). The anthropic branch keeps the existing key/model check and message. The ollama branch requires `OLLAMA_MODEL` and otherwise exits with code 2 and `Set OLLAMA_MODEL (see .env.example)`; it registers `{ name: "Ollama", api: "chat-completions", baseUrl, streamUsage: false }` with the default `http://127.0.0.1:11434/v1`. Any other value exits with code 2 and `MODEL_PROVIDER must be anthropic or ollama`. The CLI prints `Model: <name> / <id>` and passes `providerName` to the provider.

## Decisions
- [x] D1: `providerEnv === "" || providerEnv === "anthropic"` / `=== "ollama"` are exact matches with no trimming or case folding, and the provider branch runs before any key or model check (CLI is excluded from tests by the task scope).
- [x] D2: The ollama branch reads only `OLLAMA_MODEL`/`OLLAMA_BASE_URL`, and the anthropic branch reads only `ANTHROPIC_*`.
- [x] D3: `baseUrl === undefined || baseUrl === "" ? "http://127.0.0.1:11434/v1" : baseUrl` handles empty as unset and otherwise uses the value as given.
- [x] D4: The `Model:` line is written to stdout once, after the env checks and the `--eval` parse and before `Harness.start`. It is not reached on the `--samples` return or on any exit-code-2 return.

## Constitution / stack rules
- [x] The docblocks of `agentDefinition` and the constructor are updated to mention the provider. There are no parameter properties (the field is assigned explicitly), no `any` and no non-null assertions, and `providerName`/`modelId` are definitely assigned because each error branch returns.
- [x] The changes are consistent with earlier decisions: TASK-016 D3 (an empty variable counts as missing) is followed for `OLLAMA_MODEL`/`OLLAMA_BASE_URL`, and the TASK-018 D4 and TASK-021 D2 ordering is kept (eval parsed before harness start; redaction line after the summary).
- [x] The existing tests are unchanged, and TASK-016 @AC1/@AC2 still pin the full Anthropic definition.
