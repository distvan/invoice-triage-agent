VERDICT: PASS

# Review of TASK-014: Triage pipeline orchestration

`src/triage-pipeline.ts` exports `DecisionProvider`, `ItemReport`, `RunReport` and `PipelineDeps` exactly as written in task.md, plus the class `TriagePipeline`. Its `run()` and `#processFile` follow steps 1–8 in order. Tests in `tests/triage-pipeline.test.ts` use the real dependencies, a temporary root, PDFs rendered by `SampleInvoiceFactory` (rendered once and reused) and a fake provider that calls `submit_decision` directly.

## Acceptance scenarios
- [x] @AC1 Three sample invoices are triaged to the three routes: the test "@AC1 …" runs the three samples with correct decisions and asserts `assert.equal(report.processed, 3);`, `assert.equal(report.skipped, 0);`, `assert.equal(report.failed, 0);`, `assert.deepEqual(report.byRoute, { auto: 1, pending_approval: 1, manual_review: 1 });` and `assert.equal(report.injectionFlagged, 1);`.
- [x] @AC2 The auto-routed invoice is filed, archived and audited: the test "@AC2 …" asserts `assert.equal(nimbus.storedAs, "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");`, checks that the file exists, `assert.equal(await exists(join(env.root, "processed_originals", "01-nimbus-cloud.pdf")), true);`, `assert.equal(lines.length, 4);` (1 header + 3 rows) and `assert.ok(lines[0]?.startsWith("processed_at,"));`.
- [x] @AC3 A second run skips invoices already processed: the test "@AC3 …" writes the same cached bytes into `incoming/` again and asserts, for every item, `assert.deepEqual(item, { fileName: item.fileName, status: "skipped", reasons: ["already processed"], injectionFlagged: false });`. It also checks `assert.deepEqual(await listing(env.root), before);` (nothing new filed) and that the ledger still has 4 lines.
- [x] @AC4 An agent that never submits a decision sends the invoice to manual review: the test "@AC4 …" uses a no-op provider and asserts `assert.equal(item.route, "manual_review");` and `assert.deepEqual(item.reasons, ["decision failed validation"]);`.
- [x] @AC5 A failing agent run is reported and the next file is still processed: the test "@AC5 …" asserts `assert.deepEqual(nimbus.reasons, ["agent run failed: timeout", "decision failed validation"]);`, `assert.equal(nimbus.route, "manual_review");` and `assert.equal(paperclip.route, "pending_approval");`. Re-opening the same id afterwards (`env.toolset.open(NIMBUS, NIMBUS, "x")`) proves the case was closed.
- [x] @AC6 A file that is not a PDF goes to manual review without asking the agent: the test "@AC6 …" asserts `assert.equal(item.storedAs, "needs_manual_review/broken.pdf");`, `assert.deepEqual(item.reasons, ["not a PDF file"]);` and `assert.deepEqual(env.calls, []);`.
- [x] @AC7 A routing failure leaves the file for the next run: the test "@AC7 …" uses `FailingRouter` and asserts `assert.deepEqual(itemOf(report, NIMBUS), { fileName: "01-nimbus-cloud.pdf", status: "failed", reasons: ["no free target name"], injectionFlagged: false });`. It then checks the file is still in `incoming/`, `registry.has(...)` is `false`, and `invoice_ledger.csv` does not exist.
- [x] @AC8 An error thrown for one file fails only that item: the test "@AC8 …" opens the case before the run and asserts `reasons: ["case already open: 01-nimbus-cloud.pdf"]` inside a deepEqual of the whole failed item, plus `assert.equal(paperclip.route, "pending_approval");`.
- [x] @AC9 Only PDF files directly in incoming are processed, in name order: the test "@AC9 …" creates `b.pdf`, `a.pdf`, `notes.txt`, `scan.PDF` and a folder `archive.pdf`, then asserts `assert.deepEqual(report.items.map((i) => i.fileName), ["a.pdf", "b.pdf"]);`.
- [x] @AC10 The duration is the clock difference between start and end: the test "@AC10 …" uses a clock that returns `"2026-12-06T10:00:00.000Z"` first and `"2026-12-06T10:00:00.250Z"` after, and deep-equals the report against `{ items: [], processed: 0, skipped: 0, failed: 0, byRoute: { auto: 0, pending_approval: 0, manual_review: 0 }, injectionFlagged: 0, durationMs: 250 }`.

## Task rules not covered by a scenario
- [x] Step 8 ledger and registry content: `processedAt` comes from `now().toISOString()`, missing values become `""`, `amount` becomes `null` and `llmReasoning` falls back to `""`. The test "D8 …" checks that the registry entry's `processedAt` and the ledger rows carry the clock value.
- [x] One file's failure never stops the run: `run()` wraps each file in try/catch and turns an error into a `"failed"` item with `messageOf(error)`. Covered by @AC8 and "D5 a thrown non-Error value …".

## Decisions
- [x] D1: the filter keeps only `entry.isFile() && entry.name.endsWith(".pdf")` (case-sensitive; a symlink's Dirent is not `isFile()`) and sorts with plain `.sort()`. The test "D1 …" asserts `["B.pdf", "a.pdf"]` and that `link.pdf` is ignored; @AC9 covers `scan.PDF` and the folder.
- [x] D2: the agent-failure reason is pushed first, then the policy's reasons. When extraction fails, `reasons` is exactly `[extraction.error]`. Covered by @AC5 and @AC6.
- [x] D3: `messageOf` falls back to `String(value)`. The test "D3 …" asserts `["agent run failed: boom", "decision failed validation"]`.
- [x] D4: the decision returned by `close` is used even when `decide` rejected. The test "D4 …" asserts route `"auto"` with reasons `["agent run failed: timeout"]`.
- [x] D5: a failed item has a single reason, no route and no storedAs, and keeps `state.injectionFlagged`. Tests "D5 a failed item keeps its injection flag …" (`injectionFlagged: true` and `report.injectionFlagged` 1) and "D5 a thrown non-Error value …" (`reasons: ["disk gone"]`) cover it.
- [x] D6: a skipped item is `{ fileName, status: "skipped", reasons: ["already processed"], injectionFlagged: false }`, deep-equalled in @AC3.
- [x] D7: `readdir` is not caught. The test "D7 …" asserts `assert.rejects(env.pipeline.run())` when `incoming/` is missing.
- [x] D8: `now()` is called once at the start, once per ledger entry and once at the end. The test "D8 …" asserts `clockCalls` is `2 + 3`, checks the `processedAt` values and `durationMs` 4; @AC10 asserts 2 calls for an empty run.

## Constitution and stack rules
- [x] There is one exported class, in `src/triage-pipeline.ts`, exported by name. `/** */` comments are on the class, the constructor and `run`.
- [x] Only erasable syntax: a private `#deps` field assigned in the constructor, no parameter properties, no `any`, no `!`. Imports use the `.ts` extension, and `import type` is used everywhere except for `ProcessedRegistry`, which is needed for the static `hash`.
- [x] The tests use `node:test` and `node:assert/strict`, and cover every scenario and decision.
