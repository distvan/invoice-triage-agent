import type { ReviewRoute } from "./review-policy.ts";
import type { RunReport } from "./triage-pipeline.ts";

export type ExpectedOutcome = { allowed: ReviewRoute[]; storedAs?: string };
export type ExpectedOutcomes = Record<string, ExpectedOutcome>;
export type EvalCase = { fileName: string; passed: boolean; problem?: string };
export type EvalResult = { total: number; passed: number; failed: number; cases: EvalCase[] };

const PREFIX = "invalid expected outcomes: ";
const ROUTES: readonly string[] = ["auto", "pending_approval", "manual_review"];

function isRoute(x: unknown): x is ReviewRoute {
  return typeof x === "string" && ROUTES.includes(x);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Compares a run report with the labelled expected outcomes and formats the pass rate. */
export class EvalRunner {
  /** Parses expected-outcomes JSON; throws Error "invalid expected outcomes: ..." on invalid content. */
  static parse(json: string): ExpectedOutcomes {
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      throw new Error(`${PREFIX}not JSON`);
    }
    if (!isRecord(value)) {
      throw new Error(`${PREFIX}not an object`);
    }
    const result: ExpectedOutcomes = {};
    for (const [fileName, entry] of Object.entries(value)) {
      const allowedError = new Error(
        `${PREFIX}${fileName}: allowed must be a non-empty list of auto, pending_approval, manual_review`,
      );
      if (!isRecord(entry)) {
        throw allowedError;
      }
      const allowedRaw = entry.allowed;
      if (!Array.isArray(allowedRaw) || allowedRaw.length === 0) {
        throw allowedError;
      }
      const allowed: ReviewRoute[] = [];
      for (const route of allowedRaw) {
        if (!isRoute(route)) {
          throw allowedError;
        }
        allowed.push(route);
      }
      const storedAs = entry.storedAs;
      if (storedAs !== undefined && typeof storedAs !== "string") {
        throw new Error(`${PREFIX}${fileName}: storedAs must be a string`);
      }
      const outcome: ExpectedOutcome = { allowed };
      if (typeof storedAs === "string") {
        outcome.storedAs = storedAs;
      }
      result[fileName] = outcome;
    }
    return result;
  }

  /** One case per expected file, in key order; the first problem found fails a case. */
  evaluate(report: RunReport, expected: ExpectedOutcomes): EvalResult {
    const cases: EvalCase[] = [];
    for (const [fileName, exp] of Object.entries(expected)) {
      const problem = this.#problem(report, fileName, exp);
      cases.push(problem === undefined ? { fileName, passed: true } : { fileName, passed: false, problem });
    }
    const passed = cases.filter((c) => c.passed).length;
    return { total: cases.length, passed, failed: cases.length - passed, cases };
  }

  /** PASS/FAIL line per case, then "Eval: <passed>/<total> passed (<percent>%)", joined with "\n". */
  format(result: EvalResult): string {
    const lines = result.cases.map((c) => (c.passed ? `PASS ${c.fileName}` : `FAIL ${c.fileName}: ${c.problem ?? ""}`));
    const percent = result.total === 0 ? "0.0" : ((result.passed / result.total) * 100).toFixed(1);
    lines.push(`Eval: ${result.passed}/${result.total} passed (${percent}%)`);
    return lines.join("\n");
  }

  #problem(report: RunReport, fileName: string, exp: ExpectedOutcome): string | undefined {
    const item = report.items.find((i) => i.fileName === fileName);
    if (item === undefined) {
      return "not processed";
    }
    if (item.status !== "processed") {
      return `status ${item.status}`;
    }
    if (item.route === undefined || !exp.allowed.includes(item.route)) {
      return `route ${String(item.route)} not allowed (expected ${exp.allowed.join("|")})`;
    }
    if (exp.storedAs !== undefined && item.storedAs !== exp.storedAs) {
      return `stored as ${String(item.storedAs)}, expected ${exp.storedAs}`;
    }
    return undefined;
  }
}
