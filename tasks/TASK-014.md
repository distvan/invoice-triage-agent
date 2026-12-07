# TASK-014: Triage pipeline orchestration

## Description
The harness's main loop for one run over the `incoming/` folder: for every invoice it extracts the text, scans it,
lets the agent decide through the toolset, applies the review policy, files the invoice and writes the audit trail.
The LLM is behind a `DecisionProvider` interface, so the whole pipeline is tested deterministically with a fake
provider; the real OpenWorker/Anthropic provider comes in a later task.

A `TriagePipeline` class in `src/triage-pipeline.ts`, and these exported types in the same file:

```ts
export type DecisionProvider = { decide(sessionId: string): Promise<void> };
export type ItemReport = {
  fileName: string; status: "processed" | "skipped" | "failed";
  route?: ReviewRoute; storedAs?: string; reasons: string[]; injectionFlagged: boolean;
};
export type RunReport = {
  items: ItemReport[]; processed: number; skipped: number; failed: number;
  byRoute: Record<ReviewRoute, number>; injectionFlagged: number; durationMs: number;
};
export type PipelineDeps = {
  rootDir: string; extractor: InvoiceTextExtractor; scanner: InjectionScanner; toolset: TriageToolset;
  provider: DecisionProvider; vendors: VendorRegistry; policy: ReviewPolicy; paths: RoutingPathBuilder;
  router: FileRouter; registry: ProcessedRegistry; ledger: AuditLedger; now: () => Date;
};
```

All the named classes exist in `src/` (one file each, kebab-case).

- `constructor(deps: PipelineDeps)`.
- `async run(): Promise<RunReport>` – processes the `.pdf` files directly in `<rootDir>/incoming/`, sorted by name;
  other files and folders are ignored. For each file, in order:
  1. read its bytes; `ProcessedRegistry.hash`; if the registry already has the hash: item `"skipped"` with reason
     `"already processed"`, nothing else happens.
  2. `extractor.extract(bytes)`; if it fails, the route is `"manual_review"` with the extractor's error as the only
     reason; steps 3–5 are skipped.
  3. `scanner.scan(text)`.
  4. the session id is the file name; `toolset.open(id, fileName, text)`, `await provider.decide(id)`,
     `toolset.close(id)`. If `decide` rejects, the case is still closed and the reason
     `"agent run failed: <error message>"` is added.
  5. `policy.decide({ decision, crossCheckErrors, injectionFlagged, vendorKnown })` where `vendorKnown` is whether
     `vendors.find(decision.vendor)` finds the vendor (`false` without a decision); its reasons are added.
  6. `paths.build(...)` with the route, the file name and the decision's category, date, vendor and invoice number
     (for the manual-review route only the file name is used); then `router.route(fileName, path)`.
  7. if routing fails: item `"failed"` with the router's error as reason; nothing is recorded, so the file stays in
     `incoming/` for the next run.
  8. otherwise `ledger.append(...)` (with `processedAt` = `now().toISOString()`, `amount` `null` and empty strings for
     missing decision values, `llmReasoning` = the decision's `reasoning` or `""`) and
     `registry.record(hash, { fileName, route, storedAs, processedAt })`; item `"processed"`.
  The counts in `RunReport` follow the items; `byRoute` counts processed items per route (all three keys present);
  `injectionFlagged` counts items whose scan flagged; `durationMs` is the difference of `now()` at the start and end.
- One file's failure never stops the run: any error thrown while processing a file makes that item `"failed"` with
  the error message as reason, and the run continues with the next file.

## Scope
The dependencies are the project's own classes; the tests use the real ones with a temporary root folder, sample PDFs
from `SampleInvoiceFactory` (`src/sample-invoice-factory.ts`) and a fake `DecisionProvider` that calls the toolset's
`submit_decision` directly with fixed decisions. Parallel processing, cancellation and retries are out of scope.
Behaviour these rules do not state needs no extra decision, code path or test.

## Acceptance Criteria
1. With samples `"01-nimbus-cloud.pdf"`, `"05-paperclip-laptop.pdf"` and `"10-prompt-injection.pdf"` in `incoming/` and a fake provider that submits the correct decision for each, `run()` reports `processed` `3`, `byRoute` `{ auto: 1, pending_approval: 1, manual_review: 1 }` and `injectionFlagged` `1`.
2. In that run `"01-nimbus-cloud.pdf"` is stored as `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`, its original is in `processed_originals/`, and `invoice_ledger.csv` has a header and 3 rows.
3. A second `run()` on the same root (with the same PDF bytes copied into `incoming/` again) reports every item `"skipped"` with reason `"already processed"` and files nothing new.
4. A provider that never calls `submit_decision` routes the invoice to `"manual_review"` with the reason `"decision failed validation"`.
5. A provider whose `decide` rejects with `new Error("timeout")` gives the reason `"agent run failed: timeout"` and the route `"manual_review"`; the next file is still processed.
6. A file `"broken.pdf"` containing the text `"not a pdf"` is routed to `"needs_manual_review/broken.pdf"` with the reason `"not a PDF file"`, without calling the provider.
