# Spec: TASK-023 Longer request timeouts for the local Ollama model

## Context
On CPU, a local Ollama model (`llama3.2`) takes about three minutes per request. The harness's default limits
(180 s per request, 240 s per model call) cancel these requests, and the pipeline sends every invoice to manual
review. The Ollama provider registration now raises the limits. The values come from a static method on
`OpenWorkerDecisionProvider`, so a test can check them without running the CLI.

## User stories
- As the project owner running a local model, I want long model requests to finish, so that invoices are triaged
  rather than all sent to manual review.
- As a maintainer, I want the timeout values in one testable place, so that a test catches a change to them.

## Behaviour
- `OpenWorkerDecisionProvider.localModelTimeouts()` returns `{ requestMs: 600000, generationMs: 900000 }`: 10 minutes
  per request and 15 minutes per model call, retries included.
- With `MODEL_PROVIDER=ollama` the CLI registers the Ollama provider as before (name, api, base URL, `streamUsage`;
  TASK-022) and also passes `inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() }`.
- The Anthropic registration does not change and has no `inferenceOptions`.
- Nothing else in the CLI changes: output, exit codes and the order of steps stay as TASK-016, TASK-018, TASK-021
  and TASK-022 set them.

The acceptance criteria are the scenarios in `acceptance.feature` (@AC1–@AC2).

## Edge cases
- The values are fixed. They cannot be set through the environment or arguments (out of scope).
- Retry policies and other providers are out of scope.

## Decisions
See `decisions.md` (none).
