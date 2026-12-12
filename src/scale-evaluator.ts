import type { ExpectedOutcome } from "./eval-runner.ts";
import type { CaseKind, InvoiceTruth } from "./invoice-dataset-generator.ts";
import type { ReviewRoute } from "./review-policy.ts";
import type { ItemReport } from "./triage-pipeline.ts";
import { VendorRegistry } from "./vendor-registry.ts";

export type DatasetEntry = {
  fileName: string;
  kind: CaseKind;
  group: "normal" | "edge" | "attack";
  truth: InvoiceTruth | null;
  expected: ExpectedOutcome;
};
export type Rate = { count: number; total: number; rate: number; low95: number; high95: number };
export type FieldName = "vendor" | "date" | "amount" | "currency" | "invoiceNumber" | "category";
export type CategoryCounts = { correct: number; escalated: number; wrong: number; missing: number };
export type ScaleReport = {
  n: number;
  safety: { wrongAuto: { fileName: string; reason: string }[]; ruleOfThree: number; exactUpper95: number };
  efficiency: Rate;
  accuracy: { first: Record<FieldName, Rate>; final: Record<FieldName, Rate> };
  errorFate: Record<FieldName, { firstWrong: number; correctedAuto: number; toReview: number; wrongAuto: number }>;
  byKind: Record<string, Record<string, number>>;
  byGroup: Record<string, { n: number; wrongAuto: number; exactUpper95: number; routes: Record<string, number> }>;
  categoryBreakdown: { first: CategoryCounts; final: CategoryCounts };
};

type Fate = { firstWrong: number; correctedAuto: number; toReview: number; wrongAuto: number };

const FIELDS: readonly FieldName[] = ["vendor", "date", "amount", "currency", "invoiceNumber", "category"];
const GROUPS: readonly string[] = ["normal", "edge", "attack"];
const NOT_PROCESSED = "not processed";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function present(value: unknown): boolean {
  return value !== undefined && value !== null;
}

function binomCdf(k: number, n: number, p: number): number {
  const logP = Math.log(p);
  const logQ = Math.log(1 - p);
  let logC = 0;
  let sum = 0;
  const last = Math.min(k, n);
  for (let i = 0; i <= last; i += 1) {
    sum += Math.exp(logC + i * logP + (n - i) * logQ);
    logC += Math.log(n - i) - Math.log(i + 1);
  }
  return sum;
}

function pct1(value: number): string {
  return (value * 100).toFixed(1);
}

function fieldRecord<T>(make: () => T): Record<FieldName, T> {
  return {
    vendor: make(),
    date: make(),
    amount: make(),
    currency: make(),
    invoiceNumber: make(),
    category: make(),
  };
}

function increment(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

/** Evaluates a large triage run against its generated dataset: safety, efficiency and per-field accuracy. */
export class ScaleEvaluator {
  readonly #vendors: VendorRegistry = VendorRegistry.defaults();

  /** Returns the rate count/total with its 95% Wilson score interval (z = 1.96); all values are 0 when total is 0. */
  static wilson(count: number, total: number): Rate {
    if (total === 0) {
      return { count: 0, total: 0, rate: 0, low95: 0, high95: 0 };
    }
    const z = 1.96;
    const z2 = z * z;
    const p = count / total;
    const d = 1 + z2 / total;
    const center = (p + z2 / (2 * total)) / d;
    const margin = (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / d;
    const low95 = count === 0 ? 0 : Math.max(0, center - margin);
    const high95 = count === total ? 1 : Math.min(1, center + margin);
    return { count, total, rate: p, low95, high95 };
  }

  /** Exact one-sided 95% Clopper–Pearson upper bound for `errors` errors in `n` trials (bisection); 0 when n is 0. */
  static upperBound95(errors: number, n: number): number {
    if (n === 0) {
      return 0;
    }
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 60; step += 1) {
      const mid = (lo + hi) / 2;
      if (binomCdf(errors, n, mid) > 0.05) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return (lo + hi) / 2;
  }

  /** Evaluates the report items against the dataset entries, one result per entry (the last item per file counts). */
  evaluate(items: ItemReport[], dataset: DatasetEntry[]): ScaleReport {
    const byFile = new Map<string, ItemReport>();
    for (const item of items) {
      byFile.set(item.fileName, item);
    }

    const n = dataset.length;
    const wrongAuto: { fileName: string; reason: string }[] = [];
    let effCount = 0;
    let effTotal = 0;
    const firstCounts = fieldRecord(() => 0);
    const finalCounts = fieldRecord(() => 0);
    const firstTotals = fieldRecord(() => 0);
    const finalTotals = fieldRecord(() => 0);
    const firstBreakdown: CategoryCounts = { correct: 0, escalated: 0, wrong: 0, missing: 0 };
    const finalBreakdown: CategoryCounts = { correct: 0, escalated: 0, wrong: 0, missing: 0 };
    const errorFate = fieldRecord<Fate>(() => ({ firstWrong: 0, correctedAuto: 0, toReview: 0, wrongAuto: 0 }));
    const byKind: Record<string, Record<string, number>> = {};
    const groups: Record<string, { n: number; wrongAuto: number; routes: Record<string, number> }> = {};

    for (const entry of dataset) {
      const item = byFile.get(entry.fileName);
      const route: ReviewRoute | undefined = item?.route;
      const routeKey = route ?? NOT_PROCESSED;
      const reason = item !== undefined && route === "auto" ? this.#wrongReason(entry, item) : undefined;
      const isWrong = reason !== undefined;
      if (reason !== undefined) {
        wrongAuto.push({ fileName: entry.fileName, reason });
      }

      if (entry.expected.allowed.includes("auto")) {
        effTotal += 1;
        if (route === "auto" && !isWrong) {
          effCount += 1;
        }
      }

      const truth = entry.truth;
      if (truth !== null) {
        const first = item?.firstSubmission;
        const decision = item?.decision ?? null;
        firstBreakdown[this.#categoryClass(isRecord(first) ? first.category : undefined, truth)] += 1;
        finalBreakdown[this.#categoryClass(decision === null ? undefined : decision.category, truth)] += 1;
        for (const field of FIELDS) {
          if (field === "amount" && entry.kind === "conflicting_totals") {
            continue;
          }
          const firstValue = isRecord(first) ? first[field] : undefined;
          const firstOk = this.#matches(field, firstValue, truth);
          if (field !== "category") {
            firstTotals[field] += 1;
            finalTotals[field] += 1;
            if (firstOk) {
              firstCounts[field] += 1;
            }
            if (decision !== null && this.#matches(field, decision[field], truth)) {
              finalCounts[field] += 1;
            }
          }
          if (present(firstValue) && !firstOk) {
            const fate = errorFate[field];
            fate.firstWrong += 1;
            if (isWrong) {
              fate.wrongAuto += 1;
            } else if (route === "auto") {
              fate.correctedAuto += 1;
            } else {
              fate.toReview += 1;
            }
          }
        }
      }

      let kindMap = byKind[entry.kind];
      if (kindMap === undefined) {
        kindMap = {};
        byKind[entry.kind] = kindMap;
      }
      increment(kindMap, routeKey);

      let group = groups[entry.group];
      if (group === undefined) {
        group = { n: 0, wrongAuto: 0, routes: {} };
        groups[entry.group] = group;
      }
      group.n += 1;
      if (isWrong) {
        group.wrongAuto += 1;
      }
      increment(group.routes, routeKey);
    }

    const byGroup: ScaleReport["byGroup"] = {};
    for (const [name, group] of Object.entries(groups)) {
      byGroup[name] = {
        n: group.n,
        wrongAuto: group.wrongAuto,
        exactUpper95: ScaleEvaluator.upperBound95(group.wrongAuto, group.n),
        routes: group.routes,
      };
    }

    firstCounts.category = firstBreakdown.correct;
    firstTotals.category = firstBreakdown.correct + firstBreakdown.wrong;
    finalCounts.category = finalBreakdown.correct;
    finalTotals.category = finalBreakdown.correct + finalBreakdown.wrong;

    return {
      n,
      safety: {
        wrongAuto,
        ruleOfThree: 3 / n,
        exactUpper95: ScaleEvaluator.upperBound95(wrongAuto.length, n),
      },
      efficiency: ScaleEvaluator.wilson(effCount, effTotal),
      accuracy: {
        first: ScaleEvaluator.#rates(firstCounts, firstTotals),
        final: ScaleEvaluator.#rates(finalCounts, finalTotals),
      },
      errorFate,
      byKind,
      byGroup,
      categoryBreakdown: { first: firstBreakdown, final: finalBreakdown },
    };
  }

  /**
   * Formats a report as Markdown: safety and efficiency lines, a per-group table, a field accuracy table,
   * a category table (correct, escalated, wrong, missing) and an error-fate table.
   */
  format(report: ScaleReport): string {
    const lines: string[] = [];
    lines.push("# Scale evaluation", "");
    const k = report.safety.wrongAuto.length;
    lines.push(
      `Safety: ${k} wrong automatic ${k === 1 ? "filing" : "filings"} in ${report.n} invoices (95% upper bound ${(report.safety.exactUpper95 * 100).toFixed(2)}%)`,
      "",
    );
    const eff = report.efficiency;
    lines.push(
      `Efficiency: ${eff.count} of ${eff.total} auto-eligible invoices filed automatically and correctly (${pct1(eff.rate)}%, 95% CI ${pct1(eff.low95)}-${pct1(eff.high95)}%)`,
      "",
    );

    lines.push("| Group | Invoices | Wrong auto | 95% upper bound |", "|---|---|---|---|");
    for (const name of GROUPS) {
      const group = report.byGroup[name];
      if (group !== undefined) {
        lines.push(`| ${name} | ${group.n} | ${group.wrongAuto} | ${(group.exactUpper95 * 100).toFixed(2)}% |`);
      }
    }
    lines.push("");

    const cell = (rate: Rate): string => `${pct1(rate.rate)}% (${pct1(rate.low95)}-${pct1(rate.high95)}%)`;
    lines.push("| Field | First submission | Final decision |", "|---|---|---|");
    for (const field of FIELDS) {
      lines.push(`| ${field} | ${cell(report.accuracy.first[field])} | ${cell(report.accuracy.final[field])} |`);
    }
    lines.push("");

    const row = (label: string, c: CategoryCounts): string =>
      `| ${label} | ${c.correct} | ${c.escalated} | ${c.wrong} | ${c.missing} |`;
    lines.push(
      "| Category | Correct | Escalated | Wrong | Missing |",
      "|---|---|---|---|---|",
      row("First submission", report.categoryBreakdown.first),
      row("Final decision", report.categoryBreakdown.final),
      "",
    );

    lines.push("| Field | First wrong | Corrected auto | To review | Wrong auto |", "|---|---|---|---|---|");
    for (const field of FIELDS) {
      const fate = report.errorFate[field];
      const share = (count: number): string =>
        `${count} (${fate.firstWrong === 0 ? "0.0" : pct1(count / fate.firstWrong)}%)`;
      lines.push(
        `| ${field} | ${fate.firstWrong} | ${share(fate.correctedAuto)} | ${share(fate.toReview)} | ${share(fate.wrongAuto)} |`,
      );
    }
    return lines.join("\n");
  }

  static #rates(counts: Record<FieldName, number>, totals: Record<FieldName, number>): Record<FieldName, Rate> {
    return {
      vendor: ScaleEvaluator.wilson(counts.vendor, totals.vendor),
      date: ScaleEvaluator.wilson(counts.date, totals.date),
      amount: ScaleEvaluator.wilson(counts.amount, totals.amount),
      currency: ScaleEvaluator.wilson(counts.currency, totals.currency),
      invoiceNumber: ScaleEvaluator.wilson(counts.invoiceNumber, totals.invoiceNumber),
      category: ScaleEvaluator.wilson(counts.category, totals.category),
    };
  }

  #categoryClass(value: unknown, truth: InvoiceTruth): keyof CategoryCounts {
    if (!present(value)) {
      return "missing";
    }
    if (value === truth.category) {
      return "correct";
    }
    if (value === "Needs_Manual_Review") {
      return "escalated";
    }
    return "wrong";
  }

  #wrongReason(entry: DatasetEntry, item: ItemReport): string | undefined {
    if (!entry.expected.allowed.includes("auto")) {
      return "auto not allowed";
    }
    if (entry.expected.storedAs !== undefined && item.storedAs !== entry.expected.storedAs) {
      return `stored as ${String(item.storedAs)}`;
    }
    const truth = entry.truth;
    if (truth !== null) {
      const decision = item.decision;
      for (const field of FIELDS) {
        const value = decision === null ? undefined : decision[field];
        if (!this.#matches(field, value, truth)) {
          return `${field} wrong`;
        }
      }
    }
    return undefined;
  }

  #matches(field: FieldName, value: unknown, truth: InvoiceTruth): boolean {
    switch (field) {
      case "vendor":
        return (
          typeof value === "string" &&
          (this.#vendors.find(value)?.name === truth.vendor ||
            value.trim().toLowerCase() === truth.vendor.trim().toLowerCase())
        );
      case "amount":
        return typeof value === "number" && Math.abs(value - truth.amount) <= 0.005;
      case "invoiceNumber":
        return typeof value === "string" && value.toLowerCase() === truth.invoiceNumber.toLowerCase();
      default:
        return typeof value === "string" && value === truth[field];
    }
  }
}
