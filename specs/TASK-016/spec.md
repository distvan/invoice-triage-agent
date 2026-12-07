# TASK-016 Specification: OpenWorker decision provider and CLI

## Context
The `TriagePipeline` (TASK-014) asks a `DecisionProvider` to decide each invoice case, identified by the file name.
This task delivers the real provider, which runs one OpenWorker Harness SDK session per invoice with an Anthropic
model and exactly the two `TriageToolset` tools. It also delivers a CLI for a live run and an `.env.example`.
The SDK hands its own session id to tool callbacks, so the provider registers wrapped tools that translate the harness
session id into the case id (the file name).

## User stories
- As the operator, I want the agent to run with only the two triage tools, no planning, memory, scheduling, history or
  ask-user tools, and a hard limit of 8 model calls, so that a run is cheap, bounded and auditable.
- As the operator, I want the API key read by the harness from the environment and never shown to the model or
  printed, so that it cannot leak.
- As the pipeline, I want `decide(caseId)` to make the agent's tool calls land in the case `caseId`, and to reject
  when the agent run did not complete, so that the review policy routes such invoices to manual review.
- As a developer, I want `--samples` to drop the sample invoices into `incoming/`, so that I can try a live run.

## Behaviour
1. `OpenWorkerDecisionProvider.agentDefinition(modelId)` returns the exact definition stated in the task (name,
   instructions text, `defaultModel`, tools, all feature flags `false`, approvals `never`, limits 8 / 8000 / 1024 / 256).
2. `start()` registers the toolset's tools under `toolset.namespace()` (wrapped, see decisions.md D1), then creates the
   agent from `agentDefinition(modelId)` and awaits its `ready()`.
3. A wrapped tool's `execute(args, context)` calls the original `execute(args, { sessionId })`, where `sessionId` is
   the case id currently mapped to `context.sessionId`, or `"unknown"` when none is mapped.
4. `decide(caseId)` rejects with `Error("provider not started")` before `start()`. Otherwise it creates a session, maps
   its `id` to `caseId`, runs it with `"Process the invoice in this session."`, and removes the mapping in all cases.
   A status other than `"completed"` rejects with `"agent run ended: <status>"` plus `" (<failure>)"` when `failure`
   is set. Errors from the SDK objects propagate unchanged (D2).
5. CLI (`src/cli.ts`): behaviour as stated in the task, with argument handling, date, line format and error handling
   per decisions.md D3–D7. Not executed by the tests (no network, no key); tsc checks it.
6. `.env.example` in the project root: `ANTHROPIC_API_KEY=`, `ANTHROPIC_MODEL=` and a comment that `.env` is never
   committed.

Acceptance criteria: see `acceptance.feature` (@AC1–@AC7; edge cases @AC8–@AC9).

## Edge cases
- A tool call arriving after `decide` finished, or from an unknown harness session, reaches the toolset as session
  `"unknown"` and gets its `"unknown session"` result (@AC4).
- The mapping is removed when the run rejects or ends with a non-completed status (@AC8).
- A `run` that throws makes `decide` reject with the same error (@AC9, D2).
