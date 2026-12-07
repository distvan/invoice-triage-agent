# Spec for TASK-014: Triage pipeline orchestration

## Context
`TriagePipeline` (`src/triage-pipeline.ts`) is the harness's main loop for one run over `<rootDir>/incoming/`. It
connects the existing classes: extractor → scanner → toolset + `DecisionProvider` (the LLM, faked in tests) → review
policy → path builder → router → audit ledger + processed registry. All dependencies are injected (`PipelineDeps`),
so a run is fully deterministic with a fake provider and a fake clock.

## User stories
- As an operator, I run the pipeline once and every new invoice in `incoming/` is filed into `sorted/`,
  `pending_approval/` or `needs_manual_review/` and written to the audit trail, with a report of what happened.
- As an operator, I can run it again safely: invoices already processed are skipped, not filed twice.
- As an operator, a broken file, a failing agent or a failing filing step never stops the run for the other invoices.

## Behaviour
The exported types and the per-file steps 1–8 are exactly those of `task.md` (binding; not repeated here).
Refinements:
- Which files are processed and in which order: see decisions.md D1.
- Reason order and the agent-failure message: decisions.md D2, D3, D4.
- Content of `"failed"` and `"skipped"` items: decisions.md D5, D6.
- `incoming/` not listable: decisions.md D7. Clock use and `durationMs`: decisions.md D8.
- When extraction fails, the scan, the toolset, the provider and the policy are not used: `injectionFlagged` is
  `false`, the route is `"manual_review"`, the ledger entry has empty decision values and `amount` `null`.
- For a `"processed"` item, `route` and `storedAs` (the router's `storedAs`) are set, and the same `reasons` go to the
  item and to the ledger entry.
- `byRoute` always has the keys `auto`, `pending_approval`, `manual_review` (0 when none), counting processed items
  only. `processed + skipped + failed` equals `items.length`.

## Acceptance criteria
See `acceptance.feature`: @AC1–@AC6 are the task's criteria 1–6; @AC7–@AC10 are edge cases and error paths
(router failure, a thrown error, ignored files and order, duration).

## Edge cases
- Same PDF bytes under the same name again in `incoming/` → skipped, the file stays in `incoming/` (@AC3).
- Provider never submits → `decision` `null`, `vendorKnown` `false` → manual review (@AC4).
- Provider rejects → case still closed, the next file still runs (@AC5). A case already open for the same id makes
  `toolset.open` throw → that item `"failed"` (@AC8).
- Router returns `ok: false` → `"failed"`, nothing recorded, file stays in `incoming/` (@AC7).
- Empty `incoming/` → empty report, all counts 0 (@AC10).
