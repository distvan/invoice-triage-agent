VERDICT: PASS

# Review TASK-016: OpenWorker decision provider and CLI

## Acceptance scenarios
- [x] @AC1 The agent definition is locked down: `agentDefinition` returns the exact literal (name, verbatim instructions, Anthropic model, two tools, all flags `false`, approvals `never`, limits 8/8000/1024/256); test "@AC1 ..." asserts `assert.deepEqual(definition, { name: "invoice-triage-v1", ... defaultModel: { provider: "Anthropic", name: "claude-test" }, tools: ["invoices.read_invoice", "invoices.submit_decision"], planning: false, memory: false, scheduling: false, builtinTools: { askUser: false, readHistory: false }, approvals: { mode: "never" }, limits: { maxModelCalls: 8, ... } })` for `agentDefinition("claude-test")`.
- [x] @AC2 Starting registers the two tools and creates the agent: `start()` registers wrapped tools under `toolset.namespace()` and then creates the agent; test "@AC2 ..." asserts `assert.equal(fake.registrations.length, 1)`, `assert.equal(registration.namespace, "invoices")`, `assert.deepEqual(Object.keys(registration.tools).sort(), ["read_invoice", "submit_decision"])`, `assert.equal(fake.agents.length, 1)` and `assert.deepEqual(fake.agents[0], OpenWorkerDecisionProvider.agentDefinition(MODEL))`.
- [x] @AC3 A decision submitted in the harness session lands in the invoice case: `decide` maps `session.id` to `caseId` and the wrapper calls the original with `{ sessionId: <mapped case id> }`; test "@AC3 ..." opens `"01-nimbus-cloud.pdf"`, session `"sess-1"` submits VALID with `{ sessionId: "sess-1" }`, and asserts `assert.deepEqual(toolset.close("01-nimbus-cloud.pdf").decision, VALID)`.
- [x] @AC4 A tool call from an unmapped harness session is refused: the mapping is deleted in `finally` and the wrapper falls back to `"unknown"`; test "@AC4 ..." asserts `assert.deepEqual(await wrappedTool(fake, "read_invoice").execute({}, { sessionId: "sess-1" }), { error: "unknown session" })` after `decide` finished.
- [x] @AC5 A run that does not complete makes the decision fail (both rows): status check builds `agent run ended: <status>` plus ` (<failure>)`; tests assert `await assert.rejects(provider.decide("01-nimbus-cloud.pdf"), { message: "agent run ended: failed (rate limited)" })` and `await assert.rejects(provider.decide("01-nimbus-cloud.pdf"), { message: "agent run ended: cancelled" })`.
- [x] @AC6 Deciding before starting fails: `decide` throws `Error("provider not started")` when `#agent` is unset; test asserts `await assert.rejects(provider.decide("01-nimbus-cloud.pdf"), { message: "provider not started" })`.
- [x] @AC7 The example environment file holds no secret: `.env.example` holds the comment and the two empty lines; test asserts `assert.ok(lines.includes("ANTHROPIC_API_KEY="))`, `assert.ok(lines.includes("ANTHROPIC_MODEL="))` and that no such line has a value.
- [x] @AC8 The session mapping is removed after a failed run: the `finally` removes it before the status check; test asserts `await assert.rejects(provider.decide("01-nimbus-cloud.pdf"), { message: "agent run ended: failed" })` and then `assert.deepEqual(await wrappedTool(fake, "read_invoice").execute({}, { sessionId: "sess-1" }), { error: "unknown session" })`.
- [x] @AC9 An error thrown by the run is passed on unchanged: `run` is not caught (only `try/finally`); test asserts `await assert.rejects(provider.decide("01-nimbus-cloud.pdf"), { message: "network down" })` and that `"sess-1"` is unmapped afterwards.

## Task criteria not covered by a scenario
- [x] CLI (`src/cli.ts`): argument handling, `--samples` (mkdir + `writeAll` + names printed), env check with exit code 2 and the exact message (key never printed), `Harness.start` with the stated options, `setModelProvider` with `apiKeyEnv`, all components with defaults, item lines, `RunSummary` line, `shutdown()` in `finally`, and the only `as unknown as HarnessLike` assertion; per task scope it is checked by tsc only, not by tests.
- [x] The provider does not import the SDK and exports the four structural types verbatim from the task.
- [x] Constitution / stack rules: one exported class in kebab-case file, named export, `/** */` on class, `agentDefinition`, constructor, `start`, `decide`; no `any`, no `!`, erasable syntax only (private `#` fields assigned in constructor); `.ts` relative imports; `node:test` + `node:assert/strict` tests written for every scenario.

## Decisions
- [x] D1: wrapped tools copy `description` and `inputSchema` and return the original's result; @AC2 asserts equal description/inputSchema, @AC3 asserts the result `[{ accepted: true }]` passes through, @AC4 asserts `{ accepted: false, errors: ["unknown session"] }`.
- [x] D2: `newSession`/`run` errors are not caught; the mapping is set only after `newSession` resolves and removed in `finally`; @AC9 tests the `run` case including the removed mapping.
- [x] D3: CLI treats `undefined` or `""` as missing for both variables, writes the message to stderr and sets exit code 2 (CLI not run by tests, per scope).
- [x] D4: `--samples` anywhere via `includes`, first non-`--` argument as rootDir, names printed one per line, `writeAll` errors propagate.
- [x] D5: today is `new Date().toISOString().slice(0, 10)` (UTC).
- [x] D6: item line uses `route ?? status`, `storedAs ?? "-"` and reasons joined with `"; "`.
- [x] D7: pipeline errors are not caught, `harness.shutdown()` runs in `finally`; `Harness.start` is outside the `try`.

No conflict with earlier tasks' decisions (CLI's `--samples` relies on TASK-009 D1 as stated).
