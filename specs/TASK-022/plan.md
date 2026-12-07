# Plan: TASK-022

## Files
| File | Change |
|---|---|
| `src/openworker-decision-provider.ts` | modify: optional provider in `agentDefinition` and the constructor |
| `src/cli.ts` | modify: choose the provider from `MODEL_PROVIDER` |
| `.env.example` (repo root) | modify: add the provider lines and a comment |
| `tests/openworker-decision-provider.test.ts` | modify: add the tests for @AC1–@AC5 |

No new files and no new dependencies.

## `src/openworker-decision-provider.ts` (class `OpenWorkerDecisionProvider`)
- `static agentDefinition(modelId: string, provider = "Anthropic"): AgentDefinition` sets
  `defaultModel: { provider, name: modelId }`. Nothing else changes. Update the docblock: "for the given model id
  and provider (default Anthropic)".
- Add a field `readonly #provider: string;`.
- `constructor(harness: HarnessLike, toolset: TriageToolset, modelId: string, provider = "Anthropic")` assigns
  `this.#provider = provider` (no parameter properties). Update the docblock to mention the provider.
- In `start()`: `OpenWorkerDecisionProvider.agentDefinition(this.#modelId, this.#provider)`.
- The parameter type is `string`, as the task states. It is not a union.

## `src/cli.ts`
Replace the current Anthropic key check (lines 41–47) with a provider choice. Keep the `--samples` branch first and
unchanged.
```ts
const providerEnv = process.env.MODEL_PROVIDER ?? "";
let providerName: "Anthropic" | "Ollama";
let modelId: string;
if (providerEnv === "" || providerEnv === "anthropic") {
  // existing ANTHROPIC_API_KEY / ANTHROPIC_MODEL check, same message, exitCode 2, return
  providerName = "Anthropic"; modelId = <ANTHROPIC_MODEL>;
} else if (providerEnv === "ollama") {
  // OLLAMA_MODEL undefined or "" -> stderr "Set OLLAMA_MODEL (see .env.example)\n", exitCode 2, return
  providerName = "Ollama"; modelId = <OLLAMA_MODEL>;
} else {
  // stderr "MODEL_PROVIDER must be anthropic or ollama\n", exitCode 2, return
}
```
- Keep the `--eval` parse where it is now (after the checks). Then write `Model: ${providerName} / ${modelId}\n` to
  stdout, then call `Harness.start` (decisions.md D4).
- Inside the `try`: if `providerName === "Anthropic"`, call the existing `setModelProvider({ name: "Anthropic", ... })`
  unchanged. Otherwise call:
  ```ts
  const baseUrl = process.env.OLLAMA_BASE_URL;
  await harness.setModelProvider({
    name: "Ollama",
    api: "chat-completions",
    baseUrl: baseUrl === undefined || baseUrl === "" ? "http://127.0.0.1:11434/v1" : baseUrl,
    streamUsage: false,
  });
  ```
- `new OpenWorkerDecisionProvider(harness as unknown as HarnessLike, toolset, modelId, providerName)`.
- Everything else stays as it is: the item lines, the summary, the redaction line, the evaluation and `shutdown` in
  `finally`.
- Typing: TypeScript must see that `modelId` and `providerName` are assigned on every path that reaches the harness.
  For example, `return` in each error branch, or use a small helper that returns
  `{ providerName, modelId } | undefined`. Do not use non-null assertions.

## `.env.example`
The final content:
```
# Copy to .env and fill in. .env is never committed.
# MODEL_PROVIDER is anthropic (default) or ollama.
MODEL_PROVIDER=
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=
# For ollama: OLLAMA_MODEL is required; OLLAMA_BASE_URL defaults to http://127.0.0.1:11434/v1
OLLAMA_BASE_URL=
OLLAMA_MODEL=
```

## Testing approach (`tests/openworker-decision-provider.test.ts`)
Reuse the existing `fakeHarness()` helper and the `setup()` pattern. For @AC3, create the provider directly:
`new OpenWorkerDecisionProvider(fake.harness, toolset, "llama3.2", "Ollama")`. The existing tests stay as they are and
must keep passing.

| Scenario | Test |
|---|---|
| @AC1 | `test("@AC1 ... defaults to Anthropic")`: `agentDefinition("llama3.2").defaultModel` deepEquals `{ provider: "Anthropic", name: "llama3.2" }` |
| @AC2 | `test("@AC2 ... Ollama differs only in the provider")`: `defaultModel` deepEquals `{ provider: "Ollama", name: "llama3.2" }`; `{ ...ollama, defaultModel: anthropic.defaultModel }` deepEquals `agentDefinition("llama3.2")` |
| @AC3 | `test("@AC3 ...")`: after `start()`, `fake.agents.length === 1`, `fake.agents[0]?.defaultModel` deepEquals `{ provider: "Ollama", name: "llama3.2" }`, and the whole definition deepEquals `agentDefinition("llama3.2", "Ollama")` |
| @AC4 | `test("@AC4 ...")`: read `../.env.example` as the existing env test does. The lines include `"MODEL_PROVIDER="`, `"OLLAMA_BASE_URL="`, `"OLLAMA_MODEL="` and `"ANTHROPIC_API_KEY="`, and no line starts with `ANTHROPIC_API_KEY=` and is longer than that |
| @AC5 | `test("@AC5 ...")`: a provider built with three arguments; after `start()`, `fake.agents[0]?.defaultModel.provider` is `"Anthropic"` |

The existing tests already use the tags `@AC1`–`@AC9` from TASK-016. Give the new tests distinct names, prefixed
`TASK-022 @ACn`, e.g. `test("TASK-022 @AC1 the agent definition defaults to Anthropic", ...)`.

The CLI is not run by tests. tsc and Biome check it. QA reviews the CLI against spec.md and decisions.md D1–D4.
