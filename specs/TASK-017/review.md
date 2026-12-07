VERDICT: PASS

# Review of TASK-017: An agent failure always forces manual review

## Implementation summary
`src/triage-pipeline.ts` `#processFile` now sets `agentFailed = true` in the `decide` catch block and assigns `route = agentFailed ? "manual_review" : outcome.route` (line 155). The policy still runs unchanged, its reasons are still pushed after `"agent run failed: <message>"`, and no extra reason is added. The existing path expression (`route === "manual_review" || decision === null`), the ledger entry and `registry.record` all use the forced `route`. The ledger still takes vendor, amount, reasoning and the other values from `decision`. `byRoute` counts `item.route`. No other `src/` file changed. The old TASK-014 D4 test ("D4 a decision submitted before the agent run rejects is still used") is gone, and the new @AC1 test replaces it.

## Acceptance criteria
- [x] @AC1 An accepted decision followed by an agent failure is filed for manual review: the code forces the route (line 155). Test `"@AC1 TASK-017 an accepted decision followed by an agent failure goes to manual review"` (`{ "01-nimbus-cloud.pdf": "submit-then-reject" }`, where the fake provider submits `DECISIONS[id]` and then throws `new Error("timeout")`) asserts `assert.deepEqual(itemOf(report, "01-nimbus-cloud.pdf"), { fileName: "01-nimbus-cloud.pdf", status: "processed", route: "manual_review", storedAs: "needs_manual_review/01-nimbus-cloud.pdf", reasons: ["agent run failed: timeout"], injectionFlagged: false })`. It also checks the file on disk and `assert.equal(entry.route, "manual_review")` on the registry entry.
- [x] @AC2 The ledger keeps the proposed values but records the manual-review route: test `"@AC2 TASK-017 the ledger keeps ..."` asserts `assert.equal(columns[3], "manual_review")`, `assert.equal(columns[4], "Nimbus Cloud Ltd.")` and `assert.equal(columns[7], "145.50")`. These indexes match the `AuditLedger` header order (route, vendor, ..., amount via `toFixed(2)`), and the Nimbus row contains no comma or quoting.
- [x] @AC3 The policy's reasons follow the agent failure reason: test `"@AC3 TASK-017 the policy's reasons follow ..."` asserts `assert.equal(item.route, "manual_review")` and `assert.deepEqual(item.reasons, ["agent run failed: timeout", "amount above approval threshold (500 EUR)"])`. The expected value can be derived from the task's rules: amount 1249 EUR is above the EUR default threshold of 500, and `ReviewPolicy` writes `amount above approval threshold (${threshold} ${currency})`.
- [x] @AC4 A clean agent run is still filed automatically: test `"@AC4 TASK-017 a clean agent run is still filed automatically"` (`"submit"`) asserts `assert.equal(item.route, "auto")` and `assert.equal(item.storedAs, "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf")`.
- [x] @AC5 The report counts the forced item under manual review: test `"@AC5 TASK-017 the report counts ..."` asserts `assert.deepEqual(report.byRoute, { auto: 0, pending_approval: 0, manual_review: 1 })`.
- [x] Task rule "update the existing test of TASK-014 D4": the old D4 test has been removed and replaced by the @AC1 test, and `specs/TASK-014/` is untouched.
- [x] Task rule "the policy still runs; nothing else changes": the `deps.policy.decide(...)` call, the reasons order, the path, ledger and registry code are all unchanged. Existing TASK-014 tests (@AC1–@AC10, D1, D3, D5–D8) remain and the gates passed.

## Constitution and stack rules
- [x] Strict typing, no `any`, no `!`, erasable syntax only. The `/** */` comments on the class and on `run()` are still accurate: they do not mention the old D4 behaviour.
- [x] Test-first: every criterion has a `node:test` test that would fail if the forced route were removed. For example, @AC1 would get `auto` with a `sorted/...` path instead.

## Decisions
- `decisions.md` records no decisions ("None."), so there is nothing to check. The replacement of TASK-014 D4 is asked for explicitly by the task, so it is not a contradiction with an earlier decision.
