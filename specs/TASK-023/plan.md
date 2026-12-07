# Plan: TASK-023

## Files
| File | Change |
|---|---|
| `src/openworker-decision-provider.ts` | modify: add `static localModelTimeouts()` |
| `src/cli.ts` | modify: the Ollama `setModelProvider` call also passes `inferenceOptions.timeouts` |
| `tests/openworker-decision-provider.test.ts` | modify: add the tests for @AC1 and @AC2 |

No new files and no new dependencies.

## `src/openworker-decision-provider.ts` (class `OpenWorkerDecisionProvider`)
Add, next to `agentDefinition`:
```ts
/** Returns the request and model-call timeouts (ms) for a slow local model: 10 minutes per request, 15 minutes per model call including retries. */
static localModelTimeouts(): { requestMs: number; generationMs: number } {
  return { requestMs: 600000, generationMs: 900000 };
}
```
Return a new object literal on each call. Nothing else in the class changes.

## `src/cli.ts`
Only the `else` branch of the provider registration (the Ollama call) changes:
```ts
await harness.setModelProvider({
  name: "Ollama",
  api: "chat-completions",
  baseUrl: baseUrl === undefined || baseUrl === "" ? "http://127.0.0.1:11434/v1" : baseUrl,
  streamUsage: false,
  inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() },
});
```
- `OpenWorkerDecisionProvider` is already imported; no new import.
- Leave the Anthropic `setModelProvider` call exactly as it is (no `inferenceOptions`).
- Write the literal text `inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() }` on one
  line (Biome keeps it within the line width), and use the word `inferenceOptions` nowhere else in `cli.ts`, not
  even in a comment: the @AC2 test checks the source text.
- tsc checks the call against the SDK's types. If tsc rejects `inferenceOptions` on the provider registration, do not
  cast it away with `any` or `as unknown as`: stop and report it, since the task relies on the SDK accepting it.

## Testing approach (`tests/openworker-decision-provider.test.ts`)
The existing tests stay as they are and must keep passing. The tags `@AC1`…`@AC9` are taken by TASK-016 and
`TASK-022 @ACn` by TASK-022, so name the new tests `TASK-023 @ACn ...`. `readFile` is already imported.

| Scenario | Test |
|---|---|
| @AC1 | `test("TASK-023 @AC1 the local model timeouts are 10 and 15 minutes", ...)`: `OpenWorkerDecisionProvider.localModelTimeouts()` deepEquals `{ requestMs: 600000, generationMs: 900000 }` (the quoted `"600000"` and `"900000"` appear in this test). |
| @AC2 | `test("TASK-023 @AC2 only the Ollama registration passes the local model timeouts", ...)`: read `new URL("../src/cli.ts", import.meta.url)` as UTF-8. Assert that the text contains `inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() }` exactly once. Take the slice from `name: "Anthropic"` to `name: "Ollama"` (both `indexOf` >= 0, Anthropic before Ollama) and assert it does not contain `inferenceOptions`. Take the slice from `name: "Ollama"` up to the next `});` and assert it contains `OpenWorkerDecisionProvider.localModelTimeouts()`. |

The CLI is not run by tests. tsc checks it against the SDK types. QA also reviews the `cli.ts` diff: only the Ollama
call changes.
