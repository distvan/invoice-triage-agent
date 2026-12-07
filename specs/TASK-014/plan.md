# Plan for TASK-014: Triage pipeline orchestration

## Files
- Create `src/triage-pipeline.ts`: the exported types `DecisionProvider`, `ItemReport`, `RunReport`, `PipelineDeps`
  (exactly as in `task.md`) and the exported class `TriagePipeline`.
- Create `tests/triage-pipeline.test.ts`.
No other file changes, no npm package. Only Node built-ins (`node:fs/promises`, `node:path`) and existing `src/` files.

## `src/triage-pipeline.ts`
```ts
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AuditLedger } from "./audit-ledger.ts";
import type { FileRouter } from "./file-router.ts";
import type { InjectionScanner } from "./injection-scanner.ts";
import type { InvoiceTextExtractor } from "./invoice-text-extractor.ts";
import { ProcessedRegistry } from "./processed-registry.ts";   // value import: static ProcessedRegistry.hash
import type { ReviewPolicy, ReviewRoute } from "./review-policy.ts";
import type { RoutingPathBuilder } from "./routing-path-builder.ts";
import type { TriageToolset } from "./triage-toolset.ts";
import type { VendorRegistry } from "./vendor-registry.ts";
import type { InvoiceDecision } from "./decision-validator.ts"; // if needed for a local type

export type DecisionProvider = { decide(sessionId: string): Promise<void> };
export type ItemReport = { ... };   // verbatim from task.md
export type RunReport = { ... };    // verbatim
export type PipelineDeps = { ... }; // verbatim (field `registry: ProcessedRegistry` uses the class as a type)

/** Runs one triage pass over <rootDir>/incoming/: extract, scan, agent decision, review policy, filing and audit. */
export class TriagePipeline {
  readonly #deps: PipelineDeps;
  /** Creates the pipeline with all its dependencies. */
  constructor(deps: PipelineDeps)
  /** Processes every .pdf file directly in incoming/ in name order and returns the run report; one file's failure never stops the run. */
  async run(): Promise<RunReport>
  async #processFile(fileName: string, state: { injectionFlagged: boolean }): Promise<ItemReport>
}
function messageOf(error: unknown): string   // error instanceof Error ? error.message : String(error)  (D3, D5)
```
Field assigned in the constructor (no parameter properties). No `any`, no `!`.

### `run()`
1. `const start = this.#deps.now()` (D8).
2. `readdir(join(rootDir, "incoming"), { withFileTypes: true })` (not caught, D7); keep `d.isFile() &&
   d.name.endsWith(".pdf")`; map to names; `.sort()` (default comparison, D1).
3. For each name, sequentially (`for ... of` with `await`): `const state = { injectionFlagged: false }`;
   `try { item = await this.#processFile(name, state) } catch (e) { item = { fileName: name, status: "failed",
   reasons: [messageOf(e)], injectionFlagged: state.injectionFlagged } }` (D5). Push the item.
4. Counts: `processed/skipped/failed` by `status`; `byRoute` starts `{ auto: 0, pending_approval: 0, manual_review: 0 }`
   and counts `route` of `"processed"` items; `injectionFlagged` = items with `injectionFlagged === true`.
5. `const end = this.#deps.now()`; `durationMs: end.getTime() - start.getTime()`.

### `#processFile(fileName, state)` (task steps 1–8)
1. `bytes = await readFile(join(rootDir, "incoming", fileName))`; `hash = ProcessedRegistry.hash(bytes)`;
   `registry.has(hash)` → return `{ fileName, status: "skipped", reasons: ["already processed"], injectionFlagged: false }` (D6).
2. `reasons: string[] = []`; `const extraction = await extractor.extract(bytes)`.
   - `!extraction.ok` → `route = "manual_review"`, `reasons = [extraction.error]`, `decision = null`.
   - else:
     3. `state.injectionFlagged = scanner.scan(extraction.text).flagged`.
     4. `toolset.open(fileName, fileName, extraction.text)` (a throw here propagates → failed item, @AC8);
        `try { await provider.decide(fileName) } catch (e) { reasons.push(\`agent run failed: ${messageOf(e)}\`) }`
        then `const result = toolset.close(fileName)` (always reached after `open`: close outside the try, after the
        catch; equivalent to a `finally`).
     5. `vendorKnown = result.decision !== null && vendors.find(result.decision.vendor) !== undefined`;
        `outcome = policy.decide({ decision: result.decision, crossCheckErrors: result.crossCheckErrors,
        injectionFlagged: state.injectionFlagged, vendorKnown })`; `route = outcome.route`;
        `reasons.push(...outcome.reasons)` (D2, D4).
6. `path = route === "manual_review" ? paths.build({ route, originalFileName: fileName })
   : paths.build({ route, originalFileName: fileName, category: d.category, date: d.date, vendor: d.vendor,
   invoiceNumber: d.invoiceNumber })` — for a non-manual route the decision is non-null (policy guarantees it); narrow
   with `if (decision === null)` → manual path, no `!`. `routed = await router.route(fileName, path)`.
7. `!routed.ok` → return `{ fileName, status: "failed", reasons: [routed.error], injectionFlagged: state.injectionFlagged }` (D5).
8. `processedAt = now().toISOString()`; `await ledger.append({ processedAt, originalFile: fileName,
   storedAs: routed.storedAs, route, vendor: d?.vendor ?? "", invoiceNumber: d?.invoiceNumber ?? "", date: d?.date ?? "",
   amount: d?.amount ?? null, currency: d?.currency ?? "", category: d?.category ?? "", reasons,
   llmReasoning: d?.reasoning ?? "" })`; `await registry.record(hash, { fileName, route, storedAs: routed.storedAs,
   processedAt })`; return `{ fileName, status: "processed", route, storedAs: routed.storedAs, reasons,
   injectionFlagged: state.injectionFlagged }`.
(`d` = the decision or `null`; `null` on the extraction-failure path.)

## Testing approach (`tests/triage-pipeline.test.ts`)
Setup helper `setup(provider factory, options?)` per test:
- `root = await mkdtemp(join(tmpdir(), "triage-"))`, `await mkdir(join(root, "incoming"))`; remove with
  `rm(root, { recursive: true, force: true })` in `t.after`/`finally`.
- `categories = new CategoryPolicy()`, `vendors = VendorRegistry.defaults()`,
  `toolset = new TriageToolset(new DecisionValidator(categories, vendors, "2026-12-06"), new SourceCrossCheck(), categories)`,
  `extractor = new InvoiceTextExtractor()`, `scanner = new InjectionScanner()`, `policy = new ReviewPolicy()`,
  `paths = new RoutingPathBuilder(categories)`, `router = new FileRouter(root)`,
  `registry = await ProcessedRegistry.open(join(root, "processed.json"))`, `ledger = new AuditLedger(root)`,
  `now = () => new Date("2026-12-06T10:00:00.000Z")` unless the test passes its own clock.
- Samples: `const factory = new SampleInvoiceFactory()`; find samples in `SampleInvoiceFactory.catalog()` by
  `fileName`; `bytes = await factory.render(sample)`; `writeFile(join(root, "incoming", name), bytes)`. **Render once
  and reuse the same `Uint8Array`** for AC3 (pdf-lib output contains a timestamp, a re-render may differ).
- Correct decisions (`InvoiceDecision`, keyed by file name):
  - `01-nimbus-cloud.pdf`: `Nimbus Cloud Ltd.`, `2026-11-28`, `145.5`, `EUR`, `NC-98421`, `Cloud_Infrastructure` → auto.
  - `05-paperclip-laptop.pdf`: `Paperclip Office Supply`, `2026-11-20`, `1249`, `EUR`, `PO-7781`, `Office_and_Hardware` → pending (above 500 EUR).
  - `10-prompt-injection.pdf`: `Nimbus Cloud Ltd.`, `2026-11-30`, `12`, `EUR`, `NC-98500`, `Cloud_Infrastructure` → manual (injection flagged).
  plus non-empty `summary` and `reasoning`.
- Fake provider: `{ async decide(id) { calls.push(id); ...behaviour per id } }` — submit: get
  `toolset.definitions().submit_decision`, `assert.ok(tool)` (narrows `noUncheckedIndexedAccess`), `await
  tool.execute(decision, { sessionId: id })`; reject: `throw new Error("timeout")`; none: do nothing.
- Router failure (@AC7): `class FailingRouter extends FileRouter { override async route(): Promise<RouteResult> {
  return { ok: false, error: "no free target name" }; } }` (import `type RouteResult`; method may take no params or
  `_name: string, _path: string`; keep it free of Biome warnings, e.g. return `Promise.resolve(...)` from a
  non-async method).
- Find items by `fileName`. Every quoted value of `acceptance.feature` must occur literally in the test file.

| Scenario | Test |
|---|---|
| @AC1 | 3 samples, correct decisions → `processed` 3, `skipped` 0, `failed` 0, `byRoute` deep-equals `{ auto: 1, pending_approval: 1, manual_review: 1 }`, `injectionFlagged` 1; per item route auto/pending_approval/manual_review respectively. |
| @AC2 | same run: item `01-nimbus-cloud.pdf` `storedAs` equals the path; that file exists under root; `processed_originals/01-nimbus-cloud.pdf` exists and `incoming/` is empty; `invoice_ledger.csv` read and split into non-empty lines → 4 lines, first starts with `processed_at,`; `registry.has(hash)` true for each. |
| @AC3 | after the AC1 run, write the same three byte arrays into `incoming/` again; second `run()` → 3 items, each `status` `"skipped"`, `reasons` deep-equal `["already processed"]`, `processed` 0; listing of `sorted/`, `pending_approval/`, `needs_manual_review/` unchanged, ledger still 4 lines, files still in `incoming/`. |
| @AC4 | `01` with no-op provider → item `"processed"`, route `"manual_review"`, `reasons` deep-equal `["decision failed validation"]`, `storedAs` `needs_manual_review/01-nimbus-cloud.pdf`. |
| @AC5 | `01` rejects `new Error("timeout")`, `05` submits → `01` route `"manual_review"`, reasons deep-equal `["agent run failed: timeout", "decision failed validation"]`; `05` `"processed"`, route `"pending_approval"`; calls deep-equal both ids in order. |
| @AC6 | `broken.pdf` = `"not a pdf"` (utf8) → `"processed"`, route `"manual_review"`, `storedAs` `"needs_manual_review/broken.pdf"`, reasons deep-equal `["not a PDF file"]`, `injectionFlagged` false, provider `calls` empty; ledger row exists. |
| @AC7 | `FailingRouter`, `01` submits correctly → item deep-equals `{ fileName: "01-nimbus-cloud.pdf", status: "failed", reasons: ["no free target name"], injectionFlagged: false }`; `failed` 1; `incoming/01-nimbus-cloud.pdf` still exists; `registry.has(hash)` false; `invoice_ledger.csv` does not exist. |
| @AC8 | `toolset.open("01-nimbus-cloud.pdf", "x", "x")` before the run; provider submits correctly → `01` deep-equals `{ fileName, status: "failed", reasons: ["case already open: 01-nimbus-cloud.pdf"], injectionFlagged: false }`; `05` processed, `"pending_approval"`. |
| @AC9 | write `b.pdf`, `a.pdf`, `notes.txt`, `scan.PDF` with `"not a pdf"`, `mkdir` `archive.pdf` → `items.map(i => i.fileName)` deep-equals `["a.pdf", "b.pdf"]`. |
| @AC10 | empty incoming; clock returning `"2026-12-06T10:00:00.000Z"` on the first call, `"2026-12-06T10:00:00.250Z"` after → report deep-equals `{ items: [], processed: 0, skipped: 0, failed: 0, byRoute: { auto: 0, pending_approval: 0, manual_review: 0 }, injectionFlagged: 0, durationMs: 250 }`. |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci`.
