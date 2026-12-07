# Plan for TASK-017

## Files
- Modify `src/triage-pipeline.ts` (class `TriagePipeline`, private method `#processFile`). No other `src/` file changes.
- Modify `tests/triage-pipeline.test.ts`: replace the existing test
  `"D4 a decision submitted before the agent run rejects is still used"` and add the tests below.

## Code change (`#processFile`, the `extraction.ok` branch)
Remember whether `decide` rejected, and override the policy's route afterwards. Illustrative:

```ts
let agentFailed = false;
try {
  await deps.provider.decide(fileName);
} catch (error) {
  agentFailed = true;
  reasons.push(`agent run failed: ${messageOf(error)}`);
}
const result = deps.toolset.close(fileName);
decision = result.decision;
// ... vendorKnown and deps.policy.decide(...) exactly as today ...
route = agentFailed ? "manual_review" : outcome.route;
reasons.push(...outcome.reasons);
```

- Everything downstream already follows from `route`: the existing path expression
  `route === "manual_review" || decision === null ? deps.paths.build({ route, originalFileName: fileName }) : ...`
  gives `needs_manual_review/<stem>.pdf`; the ledger entry and `registry.record` use `route`; the ledger still takes
  vendor/amount/... from `decision`; `byRoute` counts `item.route`. Do not change those lines.
- Keep the policy call unchanged (it still runs); do not add a reason for the forced route.
- Update the class/method `/** */` comment of `run()` only if it mentions the old behaviour (it does not today).
- Erasable syntax only, no `any`, no `!`.

## Testing approach (`tests/triage-pipeline.test.ts`, existing `setup`/`fakeProvider` helpers)
The existing `"submit-then-reject"` behaviour of `fakeProvider` (submits `DECISIONS[id]`, then throws
`new Error("timeout")`) is exactly the provider the criteria need; reuse it. Test names start with the `@AC` id.

| Scenario | Test |
|---|---|
| @AC1 | Replace the D4 test with `"@AC1 TASK-017 an accepted decision followed by an agent failure goes to manual review"`: `{ "01-nimbus-cloud.pdf": "submit-then-reject" }`, `assert.deepEqual(itemOf(report, "01-nimbus-cloud.pdf"), { fileName: "01-nimbus-cloud.pdf", status: "processed", route: "manual_review", storedAs: "needs_manual_review/01-nimbus-cloud.pdf", reasons: ["agent run failed: timeout"], injectionFlagged: false })`; also assert the file exists at `<root>/needs_manual_review/01-nimbus-cloud.pdf` and the registry entry (`env.registry.get(ProcessedRegistry.hash(await sampleBytes(NIMBUS)))`) has `route` `"manual_review"` and that `storedAs`. |
| @AC2 | Same setup; read `ledgerLines(env.root)`: 2 lines, row (`lines[1]`) split on `,` has column 3 (route) `"manual_review"`, column 4 `"Nimbus Cloud Ltd."`, column 7 `"145.50"` (the values contain no comma, so no CSV quoting). Optionally also parse the last line of `audit.jsonl` and check `route`, `vendor`, `amount` 145.5. |
| @AC3 | `{ "05-paperclip-laptop.pdf": "submit-then-reject" }`, `PAPERCLIP` only: route `"manual_review"`, reasons `deepEqual ["agent run failed: timeout", "amount above approval threshold (500 EUR)"]`, `storedAs` `"needs_manual_review/05-paperclip-laptop.pdf"`. |
| @AC4 | `{ "01-nimbus-cloud.pdf": "submit" }`, NIMBUS only: route `"auto"`, `storedAs` `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`, reasons `[]`. |
| @AC5 | Same setup as @AC1: `assert.deepEqual(report.byRoute, { auto: 0, pending_approval: 0, manual_review: 1 })`. |

All existing tests (TASK-014 @AC1–@AC10, D1, D3, D5–D8) must keep passing unchanged; only the D4 test is replaced.
The QA gate runs `node --test`, `tsc` and `biome ci`.
