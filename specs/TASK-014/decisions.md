# Decisions for TASK-014

D1: Only regular files directly in `incoming/` whose name ends in exactly `.pdf` (case-sensitive) are processed;
`scan.PDF`, `notes.txt`, sub-folders (even one named `archive.pdf`) and symbolic links are ignored and do not appear in
`items`. Files are processed in plain string order (code-unit order, so `B.pdf` comes before `a.pdf`). Why: the router
refuses anything else anyway (TASK-010 D1 matches `.pdf` case-sensitively), and plain sorting is deterministic.

D2: An item's `reasons` follow the step order: `"agent run failed: <message>"` first, then the policy's reasons in the
policy's order. When extraction fails, `reasons` is exactly `[<extractor error>]`. Why: the task adds the reasons in
this order.

D3: If `decide` rejects with a value that is not an `Error`, the reason is `"agent run failed: "` followed by
`String(value)`. Why: a rejection value has no `message` otherwise, and the reason must still name it.

D4: A decision accepted before `decide` rejects is still used: the policy decides the route from it as usual, so such
an invoice can be filed `auto` or `pending_approval` with the reason `"agent run failed: ..."` in its reasons.
Why: the task only adds the reason and lets the policy decide; the decision was validated and cross-checked.

D5: A `"failed"` item (router failure or thrown error) has exactly one reason, the router's error or the thrown error's
message (`String(value)` for a non-`Error`), and no `route` and no `storedAs`; reasons collected before the failure are
dropped. Its `injectionFlagged` is the scan result if the scan ran before the failure, otherwise `false`, and it counts
towards the report's `injectionFlagged`. Why: "with the error as reason" means the only reason, and the scan did flag.

D6: A `"skipped"` item has `reasons` `["already processed"]`, no `route`, no `storedAs` and `injectionFlagged` `false`.
Why: nothing but the hash check happens for it.

D7: If `<rootDir>/incoming/` cannot be listed (missing, not a folder), `run()` rejects with that file system error;
no report is returned. Why: the per-file rule covers errors while processing a file, not a run that has no files list.

D8: `now()` is called exactly once at the start of the run, once for each ledger entry (its `processedAt`), and once at
the end; `durationMs` is `end.getTime() - start.getTime()`. Why: the task names these three uses, and a fixed call
pattern keeps the report reproducible with a fake clock.
