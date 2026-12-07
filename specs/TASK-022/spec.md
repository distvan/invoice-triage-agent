# Spec: TASK-022 Choose the model provider: Anthropic or a local Ollama model

## Context
The harness is model-agnostic. To measure whether triage can run without sending invoice text to the cloud, the CLI
can run the same agent against a local Ollama model through its Chat-Completions-compatible endpoint. Anthropic stays
the default, and nothing changes for existing users.

## User stories
- As the project owner, I want to point the CLI at a local Ollama model, so that I can measure triage quality without
  any invoice text leaving my machine.
- As an existing user, I want the CLI to behave as before when I set no provider, so that my setup keeps working.

## Behaviour

### `OpenWorkerDecisionProvider` (`src/openworker-decision-provider.ts`)
- `static agentDefinition(modelId, provider = "Anthropic")`: `defaultModel` is `{ provider, name: modelId }`. Every
  other field is exactly as today.
- The constructor takes an optional fourth parameter, `provider` (default `"Anthropic"`). `start()` passes it to
  `agentDefinition` together with the model id.

### CLI (`src/cli.ts`, checked by tsc only, not run by tests)
- `MODEL_PROVIDER` unset or empty means `anthropic`. See decisions.md D1 for how values are matched.
- `anthropic`: works exactly as today. `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` are required (exit code 2 with the
  existing message), and the Anthropic model provider is registered. The provider is created with
  `ANTHROPIC_MODEL` and `"Anthropic"`.
- `ollama`: requires `OLLAMA_MODEL`; if it is missing or empty, the CLI exits with code 2 and writes
  `Set OLLAMA_MODEL (see .env.example)` to stderr. No API key is needed (decisions.md D2). It registers
  `{ name: "Ollama", api: "chat-completions", baseUrl: <OLLAMA_BASE_URL or "http://127.0.0.1:11434/v1">, streamUsage: false }`
  (decisions.md D3), and creates the provider with `OLLAMA_MODEL` and `"Ollama"`.
- Any other value: exit code 2, and `MODEL_PROVIDER must be anthropic or ollama` on stderr.
- Before processing, the CLI prints `Model: <Anthropic|Ollama> / <model id>` (decisions.md D4).
- `--samples` is not affected: it needs no provider and prints no model line.

### `.env.example`
- It keeps `ANTHROPIC_API_KEY=` and `ANTHROPIC_MODEL=` with no value, and adds `MODEL_PROVIDER=`,
  `OLLAMA_BASE_URL=` and `OLLAMA_MODEL=`, also with no value. A comment says that `MODEL_PROVIDER` is `anthropic`
  (default) or `ollama`.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC4 from the task, plus @AC5 for the constructor default).

## Out of scope
Other providers, a model choice per invoice, prompts for specific models, and running the CLI in tests.
