# Plan for TASK-025

No new files. No change to `package.json`, `tsconfig.json`, `biome.json` or any other protected configuration.

## 1. `src/triage-toolset.ts` (class `TriageToolset`, unchanged API apart from the type)
- `export type CaseResult = { decision: InvoiceDecision | null; firstSubmission: unknown; crossCheckErrors: string[]; attempts: number };`
- Private `Case` type: add `firstSubmission: unknown` and `submitted: boolean` (needed because the first argument
  value may itself be `undefined`/`null`; do not use `firstSubmission === null` as "no call yet").
- `open`: initialise `firstSubmission: null, submitted: false`.
- `#submitDecision`: right after the case is found (after the unknown-session return, **before** the
  "already accepted" / "no attempts left" checks), `if (!c.submitted) { c.submitted = true; c.firstSubmission = args; }`.
  Store the value itself, no copy (decisions.md D5). Everything else unchanged.
- `close`: return `{ decision: c.decision, firstSubmission: c.firstSubmission, crossCheckErrors: [...], attempts }`.
- Update the `close` doc comment to mention the first submission.

## 2. `src/triage-pipeline.ts` (class `TriagePipeline`)
- `ItemReport` gets two required fields: `decision: InvoiceDecision | null;` and `firstSubmission: unknown;`.
- `PipelineDeps` gets `onItem?: (item: ItemReport) => Promise<void>;`.
- `FileState` becomes `{ injectionFlagged: boolean; redactions: number; decision: InvoiceDecision | null; firstSubmission: unknown }`,
  initialised with `null` for both new fields in `run()`.
- `#processFile`:
  - skipped return: add `decision: null, firstSubmission: null`.
  - after `deps.toolset.close(fileName)`: `state.decision = result.decision; state.firstSubmission = result.firstSubmission;`
    (keep the local `decision` variable as today).
  - routing-failure return and processed return: add `decision: state.decision, firstSubmission: state.firstSubmission`.
  - extraction failure: state stays `null` → both `null` naturally.
- New private helper `#failedItem(fileName: string, state: FileState, error: unknown): ItemReport` returning
  `{ fileName, status: "failed", reasons: [messageOf(error)], injectionFlagged, redactions, decision, firstSubmission }`
  from `state`; use it in the existing `catch`.
- In the `run()` loop, after the item is built and before `items.push(item)`:
  ```ts
  const onItem = this.#deps.onItem;
  if (onItem !== undefined) {
    try { await onItem(item); } catch (error) { item = this.#failedItem(name, state, error); }
  }
  ```
  `onItem` is not called again with the replaced item (D3). Counting below stays as is (it reads `items`).
- Update the `run()` doc comment: mentions `onItem` per finished item.
- `src/cli.ts` needs no change (`onItem` is optional).

## 3. Existing tests to update (required by the task)
- `tests/triage-toolset.test.ts`: every `assert.deepEqual(toolset.close(...), {...})` gets `firstSubmission`:
  line 94 and 141 → `VALID`; 115 → `{ ...VALID, amount: 10 }`; 177 → `WRONG_AMOUNT`; 193 and 207 → `null`.
- `tests/triage-pipeline.test.ts`: the deep-equal item literals get the new fields:
  @AC3 skipped items → `decision: null, firstSubmission: null`; @AC7, TASK-021 @AC7 (routing failure after submit),
  TASK-017 @AC1 → `decision: DECISIONS[NIMBUS]`-value, `firstSubmission:` the same object;
  @AC8 (case already open, fails before close) → both `null`;
  D5 injection routing failure → the `10-prompt-injection.pdf` decision for both; D5 string router → Nimbus decision for both.
  Use a local `const nimbus = DECISIONS[NIMBUS]; assert.ok(nimbus);` where needed (no `!`).
- `tests/eval-runner.test.ts`: helper `item()` defaults add `decision: null, firstSubmission: null`.
- `tests/run-summary.test.ts` and any other file that builds an `ItemReport` literal: add the two fields (tsc finds them).

## 4. Test helpers to add in `tests/triage-pipeline.test.ts`
- `Behaviour` gains `"invalid-only"` (the fake provider submits `{ vendor: "x" }` and nothing else).
- `Options` gains `onItem?: (item: ItemReport) => Promise<void>`, passed to `TriagePipeline` only when given
  (with `exactOptionalPropertyTypes` absent, `onItem: options.onItem` is fine).

## Testing approach (scenario → test)
| Scenario | Test |
|---|---|
| @AC1 | `tests/triage-toolset.test.ts` "TASK-025 @AC1 the first submission is kept even when it failed validation": open, submit `{ vendor: "x" }` (rejected), submit `VALID` (accepted); `close` deep-equals `{ decision: VALID, firstSubmission: { vendor: "x" }, crossCheckErrors: [], attempts: 2 }`. |
| @AC2 | toolset "TASK-025 @AC2 a case without submission": `close` gives `firstSubmission` `null` and `decision` `null`. |
| @AC3 | pipeline "TASK-025 @AC3": `"01-nimbus-cloud.pdf"` with `"submit"`; `item.decision?.invoiceNumber === "NC-98421"`, `item.firstSubmission` deep-equals `DECISIONS["01-nimbus-cloud.pdf"]`. |
| @AC4 | pipeline "TASK-025 @AC4" (two tests): second run → skipped item has both `null`; `broken.pdf` ("not a pdf") → both `null`. |
| @AC5 | pipeline "TASK-025 @AC5" (two tests): `onItem` pushes `item.fileName`; recorded `[NIMBUS, PAPERCLIP, INJECTION]`. Throwing `new Error("save failed")` for NIMBUS → NIMBUS item `status` `"failed"`, `reasons` `["save failed"]`, no `route`; the other two `"processed"`; `report.failed === 1`, `report.processed === 2`. |
| @AC6 | pipeline "TASK-025 @AC6": `"invalid-only"` → `decision` `null`, `firstSubmission` deep-equals `{ vendor: "x" }`. |
| @AC7 | pipeline "TASK-025 @AC7": `"reject"` → both `null`. |
| @AC8 | covered by the updated @AC7 / TASK-021 @AC7 routing-failure deep-equals (decision and first submission kept), plus an explicit `decision?.invoiceNumber === "NC-98421"` check in a "TASK-025 @AC8" test. |
| @AC9 | pipeline "TASK-025 @AC9": NIMBUS and PAPERCLIP, `onItem` counts calls per name and, for NIMBUS, asserts `env.calls` deep-equals `[NIMBUS]` at call time (then throws); afterwards each name was passed exactly once and `env.calls` is `[NIMBUS, PAPERCLIP]`. |

QA gate: `node --test`, `tsc`, `biome ci` must all pass.
