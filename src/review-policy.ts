import type { InvoiceDecision } from "./decision-validator.ts";

export type ReviewRoute = "auto" | "pending_approval" | "manual_review";
export type ReviewInput = {
  decision: InvoiceDecision | null;
  crossCheckErrors: readonly string[];
  injectionFlagged: boolean;
  vendorKnown: boolean;
};
export type ReviewOutcome = { route: ReviewRoute; reasons: string[] };

const DEFAULT_THRESHOLDS: Readonly<Record<string, number>> = { EUR: 500, USD: 550, HUF: 200000 };

/** Rule-based routing of a validated invoice decision to automatic filing, approval or manual review. */
export class ReviewPolicy {
  readonly #thresholds: Readonly<Record<string, number>>;

  /** Creates a policy with an approval threshold per currency; defaults to { EUR: 500, USD: 550, HUF: 200000 }. */
  constructor(thresholds?: Readonly<Record<string, number>>) {
    this.#thresholds = thresholds ?? DEFAULT_THRESHOLDS;
  }

  /** Applies the review rules in order and returns the route and every applying reason. */
  decide(input: ReviewInput): ReviewOutcome {
    const manual: string[] = [];
    const approval: string[] = [];
    const { decision } = input;

    if (decision === null) {
      manual.push("decision failed validation");
    }
    if (input.injectionFlagged) {
      manual.push("possible prompt injection in the invoice text");
    }
    if (input.crossCheckErrors.length > 0) {
      manual.push("extracted data does not match the invoice text");
    }
    if (decision !== null) {
      if (decision.category === "Needs_Manual_Review") {
        manual.push("agent requested manual review");
      }
      if (!input.vendorKnown) {
        approval.push("unknown vendor");
      }
      const currency = decision.currency;
      const threshold = Object.hasOwn(this.#thresholds, currency) ? this.#thresholds[currency] : undefined;
      if (threshold === undefined) {
        approval.push(`no approval threshold for currency ${currency}`);
      } else if (decision.amount > threshold) {
        approval.push(`amount above approval threshold (${String(threshold)} ${currency})`);
      }
    }

    const reasons = [...manual, ...approval];
    let route: ReviewRoute = "auto";
    if (manual.length > 0) {
      route = "manual_review";
    } else if (approval.length > 0) {
      route = "pending_approval";
    }
    return { route, reasons };
  }
}
