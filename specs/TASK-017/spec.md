# TASK-017: An agent failure always forces manual review

## Context
`TriagePipeline.run()` (TASK-014) still uses a decision that was accepted before `provider.decide` rejected, so such
an invoice can be filed `auto` or `pending_approval` (TASK-014 D4). A finance process should not file an invoice
automatically from an agent run that did not end cleanly.

## Change recorded by this task
**TASK-014 D4 is replaced** (the task changes it explicitly; `specs/TASK-014/` stays untouched):
whenever `provider.decide` rejects, the item's route is `"manual_review"`, whatever decision was accepted and whatever
route the review policy chose. Everything else about that item stays as TASK-014 defined it:
- the policy still runs on the accepted decision (or `null`) exactly as before;
- `reasons` = `"agent run failed: <message>"` first (TASK-014 D3 for non-`Error` values), then the policy's reasons in
  the policy's order; no extra reason is added for the forced route;
- the file goes to `needs_manual_review/<stem>.pdf`, built from the file name only (same `_2` collision rule as every
  manual-review invoice, via `FileRouter`);
- the ledger row (CSV and JSONL) and the registry entry carry route `"manual_review"`; the ledger still holds the
  accepted decision's vendor, invoice number, date, amount, currency, category and reasoning (empty values when there
  was no decision, as before);
- `report.byRoute` counts the item under `manual_review`.

When `decide` resolves normally, nothing changes.

## User stories
- As a finance controller, I want every invoice whose agent run failed to land in manual review, so that nothing is
  filed automatically from an unclean run.
- As a reviewer, I want the ledger to still show what the agent proposed, so that I can review the invoice quickly.

## Acceptance criteria
See `acceptance.feature` (`@AC1`–`@AC5`), copied from the task.

## Edge cases
- Agent rejects without submitting anything: already `manual_review` (TASK-014 AC5); unchanged.
- Policy itself chooses `manual_review` after a rejection (e.g. injection flagged): route stays `manual_review`,
  reasons unchanged.
- Extraction failure: `decide` is never called; unchanged.

## Decisions
None new (see `decisions.md`); the replacement of TASK-014 D4 is stated by the task itself.

## Out of scope
`ReviewPolicy`, `RoutingPathBuilder`, `FileRouter`, `AuditLedger`, `ProcessedRegistry` are not changed.
