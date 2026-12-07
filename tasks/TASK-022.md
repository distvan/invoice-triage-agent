# TASK-022: Choose the model provider: Anthropic or a local Ollama model

## Description
The OpenWorker Harness SDK is model-agnostic. To answer "can this run without sending invoice text to the cloud?"
with a measurement, the CLI must be able to run the same harness against a local model served by Ollama, through its
Chat-Completions-compatible endpoint. Anthropic stays the default.

1. `src/openworker-decision-provider.ts`:
   - `static agentDefinition(modelId: string, provider?: string)` – `defaultModel` is `{ provider: <provider>, name: modelId }`;
     `provider` defaults to `"Anthropic"`. Everything else in the definition is unchanged.
   - The constructor gets an optional fourth parameter `provider?: string` (default `"Anthropic"`), passed to
     `agentDefinition` in `start()`.
2. `src/cli.ts` reads `MODEL_PROVIDER` from the environment (empty or unset means `anthropic`):
   - `anthropic`: exactly as today (`ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` required).
   - `ollama`: requires `OLLAMA_MODEL` (else exit code 2 and the message `"Set OLLAMA_MODEL (see .env.example)"`);
     no API key is needed. It registers
     `harness.setModelProvider({ name: "Ollama", api: "chat-completions", baseUrl: <OLLAMA_BASE_URL or "http://127.0.0.1:11434/v1">, streamUsage: false })`
     and creates the provider with that model and `"Ollama"`.
   - any other value: exit code 2 and the message `"MODEL_PROVIDER must be anthropic or ollama"`.
   - Before processing, the CLI prints one line `"Model: <Anthropic|Ollama> / <model id>"`.
3. `.env.example` additionally contains the lines `MODEL_PROVIDER=`, `OLLAMA_BASE_URL=` and `OLLAMA_MODEL=`, with a
   comment that `MODEL_PROVIDER` is `anthropic` (default) or `ollama`.

## Scope
The CLI is not run by the tests (tsc checks it). Other providers, per-invoice model choice and model-specific prompts
are out of scope. Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. `OpenWorkerDecisionProvider.agentDefinition("llama3.2")` still has `defaultModel` `{ provider: "Anthropic", name: "llama3.2" }`.
2. `OpenWorkerDecisionProvider.agentDefinition("llama3.2", "Ollama")` has `defaultModel` `{ provider: "Ollama", name: "llama3.2" }` and otherwise equals the Anthropic definition.
3. A provider created with `"Ollama"` as fourth constructor argument passes a definition with provider `"Ollama"` to the fake harness's `createAgent` in `start()`.
4. `.env.example` contains `MODEL_PROVIDER=`, `OLLAMA_BASE_URL=` and `OLLAMA_MODEL=`, and still `ANTHROPIC_API_KEY=` with no value.
