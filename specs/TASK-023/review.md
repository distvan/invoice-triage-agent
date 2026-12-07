VERDICT: PASS

# Review: TASK-023 Longer request timeouts for the local Ollama model

## Acceptance criteria
- [x] @AC1 The local model timeouts are 10 minutes per request and 15 minutes per model call: `src/openworker-decision-provider.ts` adds `static localModelTimeouts()` with a `/** */` comment, returning `{ requestMs: 600000, generationMs: 900000 }`. Test `TASK-023 @AC1 the local model timeouts are 10 and 15 minutes` asserts `assert.deepEqual(timeouts, { requestMs: 600000, generationMs: 900000 });`, `assert.equal(String(timeouts.requestMs), "600000");` and `assert.equal(String(timeouts.generationMs), "900000");`.
- [x] @AC2 Only the Ollama provider registration uses the local model timeouts: in `src/cli.ts` the Ollama `setModelProvider` call (lines 87–93) adds `inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() },`. The Anthropic call (lines 80–84) still has only `name`, `api` and `credentials`, and `inferenceOptions` appears nowhere else in `cli.ts`. Test `TASK-023 @AC2 only the Ollama registration passes the local model timeouts` asserts `assert.equal(source.split(call).length - 1, 1);`, `assert.ok(!source.slice(anthropic, ollama).includes("inferenceOptions"));` and `assert.ok(source.slice(ollama, end).includes("OpenWorkerDecisionProvider.localModelTimeouts()"));`.
- [x] Task criterion "use it in `src/cli.ts`" / the Anthropic registration does not change: covered by @AC2 above. tsc accepts `inferenceOptions` against the SDK types without a cast (the gate passed, and the code has no `any` or `as unknown as`).

## Constitution and stack rules
- [x] The public static method has a `/** */` comment. It uses erasable syntax only, has no `any` and no non-null assertion, and the tests are `node:test` with `node:assert/strict`.
- [x] Test-first order is followed in tasks.md. The existing tests are unchanged.

## Decisions
- [x] decisions.md lists no decisions ("None."). Nothing in the code contradicts the earlier decisions (TASK-016 D3/D4, TASK-022 D1–D4): the Ollama name, api, base-URL default and `streamUsage` are unchanged.
