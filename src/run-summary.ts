import type { RunReport } from "./triage-pipeline.ts";

/** Formats a triage run report as a one-line business summary. */
export class RunSummary {
  readonly #minutesPerInvoice: number;

  /** Creates the formatter; `minutesPerInvoice` (default 4) is the manual time each auto-routed invoice saves. */
  constructor(minutesPerInvoice = 4) {
    this.#minutesPerInvoice = minutesPerInvoice;
  }

  /** Returns the summary line of the report: eight parts joined with " | ". */
  format(report: RunReport): string {
    // Round to tenths on the integer scale first: (0.95).toFixed(1) would give "0.9" due to binary floating point.
    const tenths = Math.round(report.durationMs / 100);
    const seconds = (tenths / 10).toFixed(1);
    const noun = report.processed === 1 ? "invoice" : "invoices";
    const saved = report.byRoute.auto * this.#minutesPerInvoice;
    const parts = [
      `Processed ${report.processed} ${noun} in ${seconds} seconds`,
      `${report.byRoute.auto} auto-routed`,
      `${report.byRoute.pending_approval} pending approval`,
      `${report.byRoute.manual_review} manual review`,
      `${report.injectionFlagged} prompt injection flagged`,
      `${report.skipped} skipped`,
      `${report.failed} failed`,
      `Estimated manual time saved: ~${saved} min (${this.#minutesPerInvoice} min per auto-routed invoice)`,
    ];
    return parts.join(" | ");
  }
}
