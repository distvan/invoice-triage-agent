# TASK-023: Longer request timeouts for the local Ollama model

## Description
A live run against a local model (`llama3.2` in Ollama, CPU only) failed: single model requests took about three
minutes and were cancelled by the harness's default limits (180 s per request, 240 s per model call). The harness then
reported a transport failure and the pipeline sent the invoices to manual review. The OpenWorker Harness SDK lets a
provider registration raise these limits with `inferenceOptions.timeouts`.

Change `src/cli.ts`: the Ollama provider registration (`MODEL_PROVIDER=ollama`) additionally passes
`inferenceOptions: { timeouts: { requestMs: 600000, generationMs: 900000 } }` (10 minutes per request, 15 minutes per
model call, including retries). The Anthropic registration does not change.

To make the values testable without running the CLI, add a static method to `OpenWorkerDecisionProvider`
(`src/openworker-decision-provider.ts`): `static localModelTimeouts(): { requestMs: number; generationMs: number }`
returning exactly these two values, and use it in `src/cli.ts`.

## Scope
Configurable timeouts, other providers and retry policies are out of scope. The CLI is not run by the tests (tsc
checks it). Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. `OpenWorkerDecisionProvider.localModelTimeouts()` returns `{ requestMs: 600000, generationMs: 900000 }`.
2. `src/cli.ts` passes `OpenWorkerDecisionProvider.localModelTimeouts()` as `inferenceOptions.timeouts` in the Ollama provider registration, and the Anthropic registration has no `inferenceOptions`.
