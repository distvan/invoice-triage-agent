# Tasks for TASK-017

- [ ] 1. In `tests/triage-pipeline.test.ts`, replace the test `"D4 a decision submitted before the agent run rejects is still used"` with the @AC1 test from `plan.md` (route `manual_review`, `storedAs` `needs_manual_review/01-nimbus-cloud.pdf`, reasons `["agent run failed: timeout"]`, file on disk, registry route).
- [ ] 2. Add the @AC2 test (ledger row: route `manual_review`, vendor `Nimbus Cloud Ltd.`, amount `145.50`).
- [ ] 3. Add the @AC3 test (paperclip: route `manual_review`, reasons `["agent run failed: timeout", "amount above approval threshold (500 EUR)"]`).
- [ ] 4. Add the @AC4 test (clean run: `auto`, sorted path).
- [ ] 5. Add the @AC5 test (`byRoute` `{ auto: 0, pending_approval: 0, manual_review: 1 }`).
- [ ] 6. In `src/triage-pipeline.ts` `#processFile`: add `agentFailed`, set it in the `decide` catch, and set `route = agentFailed ? "manual_review" : outcome.route`; leave the policy call, reasons order, path, ledger and registry code as they are.
- [ ] 7. Run `node --test`, `tsc` and `biome ci`; all existing tests other than the replaced D4 test pass unchanged.
