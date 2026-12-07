import assert from "node:assert/strict";
import { test } from "node:test";
import { RunSummary } from "../src/run-summary.ts";
import type { RunReport } from "../src/triage-pipeline.ts";

function report(overrides: Partial<RunReport>): RunReport {
  return {
    items: [],
    processed: 0,
    skipped: 0,
    failed: 0,
    byRoute: { auto: 0, pending_approval: 0, manual_review: 0 },
    injectionFlagged: 0,
    redactedValues: 0,
    durationMs: 0,
    ...overrides,
  };
}

const typical = report({
  processed: 12,
  durationMs: 18400,
  byRoute: { auto: 7, pending_approval: 3, manual_review: 2 },
  injectionFlagged: 1,
  skipped: 0,
  failed: 0,
});

test("@AC1 summary of a typical run with the default minutes per invoice", () => {
  assert.equal(
    new RunSummary().format(typical),
    "Processed 12 invoices in 18.4 seconds | 7 auto-routed | 3 pending approval | 2 manual review | 1 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~28 min (4 min per auto-routed invoice)",
  );
});

test("@AC2 configured minutes per invoice change the estimate", () => {
  const line = new RunSummary(6).format(typical);
  assert.equal(line.endsWith("Estimated manual time saved: ~42 min (6 min per auto-routed invoice)"), true);
});

test("@AC3 a single invoice is singular and the duration has one decimal", () => {
  const line = new RunSummary().format(report({ processed: 1, durationMs: 950 }));
  assert.equal(line.startsWith("Processed 1 invoice in 1.0 seconds"), true);
});

test("@AC4 an empty run", () => {
  assert.equal(
    new RunSummary().format(report({})),
    "Processed 0 invoices in 0.0 seconds | 0 auto-routed | 0 pending approval | 0 manual review | 0 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~0 min (4 min per auto-routed invoice)",
  );
});
