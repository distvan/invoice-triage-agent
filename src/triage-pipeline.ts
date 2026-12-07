import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AuditLedger } from "./audit-ledger.ts";
import type { InvoiceDecision } from "./decision-validator.ts";
import type { FileRouter } from "./file-router.ts";
import type { InjectionScanner } from "./injection-scanner.ts";
import type { InvoiceTextExtractor } from "./invoice-text-extractor.ts";
import { ProcessedRegistry } from "./processed-registry.ts";
import type { ReviewPolicy, ReviewRoute } from "./review-policy.ts";
import type { RoutingPathBuilder } from "./routing-path-builder.ts";
import type { SensitiveDataRedactor } from "./sensitive-data-redactor.ts";
import type { TriageToolset } from "./triage-toolset.ts";
import type { VendorRegistry } from "./vendor-registry.ts";

export type DecisionProvider = { decide(sessionId: string): Promise<void> };
export type ItemReport = {
  fileName: string;
  status: "processed" | "skipped" | "failed";
  route?: ReviewRoute;
  storedAs?: string;
  reasons: string[];
  injectionFlagged: boolean;
  redactions: number;
};
export type RunReport = {
  items: ItemReport[];
  processed: number;
  skipped: number;
  failed: number;
  byRoute: Record<ReviewRoute, number>;
  injectionFlagged: number;
  redactedValues: number;
  durationMs: number;
};
export type PipelineDeps = {
  rootDir: string;
  extractor: InvoiceTextExtractor;
  scanner: InjectionScanner;
  redactor: SensitiveDataRedactor;
  toolset: TriageToolset;
  provider: DecisionProvider;
  vendors: VendorRegistry;
  policy: ReviewPolicy;
  paths: RoutingPathBuilder;
  router: FileRouter;
  registry: ProcessedRegistry;
  ledger: AuditLedger;
  now: () => Date;
};

type FileState = { injectionFlagged: boolean; redactions: number };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs one triage pass over <rootDir>/incoming/: extract, scan, redact, agent decision, review policy, filing and audit. */
export class TriagePipeline {
  readonly #deps: PipelineDeps;

  /** Creates the pipeline with all its dependencies. */
  constructor(deps: PipelineDeps) {
    this.#deps = deps;
  }

  /** Processes every .pdf file directly in incoming/ in name order and returns the run report; one file's failure never stops the run. */
  async run(): Promise<RunReport> {
    const start = this.#deps.now();
    const entries = await readdir(join(this.#deps.rootDir, "incoming"), { withFileTypes: true });
    const names = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".pdf"))
      .map((entry) => entry.name)
      .sort();

    const items: ItemReport[] = [];
    for (const name of names) {
      const state: FileState = { injectionFlagged: false, redactions: 0 };
      let item: ItemReport;
      try {
        item = await this.#processFile(name, state);
      } catch (error) {
        item = {
          fileName: name,
          status: "failed",
          reasons: [messageOf(error)],
          injectionFlagged: state.injectionFlagged,
          redactions: state.redactions,
        };
      }
      items.push(item);
    }

    const byRoute: Record<ReviewRoute, number> = { auto: 0, pending_approval: 0, manual_review: 0 };
    let processed = 0;
    let skipped = 0;
    let failed = 0;
    let injectionFlagged = 0;
    let redactedValues = 0;
    for (const item of items) {
      redactedValues += item.redactions;
      if (item.status === "processed") {
        processed += 1;
        if (item.route !== undefined) {
          byRoute[item.route] += 1;
        }
      } else if (item.status === "skipped") {
        skipped += 1;
      } else {
        failed += 1;
      }
      if (item.injectionFlagged) {
        injectionFlagged += 1;
      }
    }

    const end = this.#deps.now();
    return {
      items,
      processed,
      skipped,
      failed,
      byRoute,
      injectionFlagged,
      redactedValues,
      durationMs: end.getTime() - start.getTime(),
    };
  }

  async #processFile(fileName: string, state: FileState): Promise<ItemReport> {
    const deps = this.#deps;
    const bytes = await readFile(join(deps.rootDir, "incoming", fileName));
    const hash = ProcessedRegistry.hash(bytes);
    if (deps.registry.has(hash)) {
      return { fileName, status: "skipped", reasons: ["already processed"], injectionFlagged: false, redactions: 0 };
    }

    let reasons: string[] = [];
    let route: ReviewRoute;
    let decision: InvoiceDecision | null = null;
    const extraction = await deps.extractor.extract(bytes);
    if (!extraction.ok) {
      route = "manual_review";
      reasons = [extraction.error];
    } else {
      state.injectionFlagged = deps.scanner.scan(extraction.text).flagged;
      const redacted = deps.redactor.redact(extraction.text);
      const counts = redacted.counts;
      state.redactions = counts.EMAIL + counts.IBAN + counts.BANK_ACCOUNT + counts.TAX_ID;
      deps.toolset.open(fileName, fileName, redacted.text);
      let agentFailed = false;
      try {
        await deps.provider.decide(fileName);
      } catch (error) {
        agentFailed = true;
        reasons.push(`agent run failed: ${messageOf(error)}`);
      }
      const result = deps.toolset.close(fileName);
      decision = result.decision;
      const vendorKnown = decision !== null && deps.vendors.find(decision.vendor) !== undefined;
      const outcome = deps.policy.decide({
        decision,
        crossCheckErrors: result.crossCheckErrors,
        injectionFlagged: state.injectionFlagged,
        vendorKnown,
      });
      route = agentFailed ? "manual_review" : outcome.route;
      reasons.push(...outcome.reasons);
    }

    const path =
      route === "manual_review" || decision === null
        ? deps.paths.build({ route, originalFileName: fileName })
        : deps.paths.build({
            route,
            originalFileName: fileName,
            category: decision.category,
            date: decision.date,
            vendor: decision.vendor,
            invoiceNumber: decision.invoiceNumber,
          });
    const routed = await deps.router.route(fileName, path);
    if (!routed.ok) {
      return {
        fileName,
        status: "failed",
        reasons: [routed.error],
        injectionFlagged: state.injectionFlagged,
        redactions: state.redactions,
      };
    }

    const processedAt = deps.now().toISOString();
    await deps.ledger.append({
      processedAt,
      originalFile: fileName,
      storedAs: routed.storedAs,
      route,
      vendor: decision?.vendor ?? "",
      invoiceNumber: decision?.invoiceNumber ?? "",
      date: decision?.date ?? "",
      amount: decision?.amount ?? null,
      currency: decision?.currency ?? "",
      category: decision?.category ?? "",
      reasons,
      llmReasoning: decision?.reasoning ?? "",
    });
    await deps.registry.record(hash, { fileName, route, storedAs: routed.storedAs, processedAt });
    return {
      fileName,
      status: "processed",
      route,
      storedAs: routed.storedAs,
      reasons,
      injectionFlagged: state.injectionFlagged,
      redactions: state.redactions,
    };
  }
}
