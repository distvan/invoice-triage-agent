import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { EvalRunner, type ExpectedOutcomes } from "../src/eval-runner.ts";
import type { ItemReport, RunReport } from "../src/triage-pipeline.ts";

const NIMBUS = "01-nimbus-cloud.pdf";
const NIMBUS_STORED = "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf";
const PREFIX = /^invalid expected outcomes: /;

function report(items: ItemReport[]): RunReport {
  return {
    items,
    processed: 0,
    skipped: 0,
    failed: 0,
    byRoute: { auto: 0, pending_approval: 0, manual_review: 0 },
    injectionFlagged: 0,
    redactedValues: 0,
    durationMs: 0,
  };
}

function item(overrides: Partial<ItemReport> & { fileName: string }): ItemReport {
  return {
    status: "processed",
    reasons: [],
    injectionFlagged: false,
    redactions: 0,
    decision: null,
    firstSubmission: null,
    ...overrides,
  };
}

const other = item({ fileName: "99-unrelated.pdf", route: "auto", storedAs: "sorted/other.pdf" });

test("@AC1 a correctly filed invoice passes", () => {
  const expected: ExpectedOutcomes = { "01-nimbus-cloud.pdf": { allowed: ["auto"], storedAs: NIMBUS_STORED } };
  const runner = new EvalRunner();
  const result = runner.evaluate(
    report([item({ fileName: NIMBUS, route: "auto", storedAs: NIMBUS_STORED }), other]),
    expected,
  );
  assert.equal(result.total, 1);
  assert.equal(result.passed, 1);
  assert.equal(result.failed, 0);
  assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: true });
  assert.equal(runner.format(result), "PASS 01-nimbus-cloud.pdf\nEval: 1/1 passed (100.0%)");
});

test("@AC2 an automatically filed invoice that needed review fails", () => {
  const expected: ExpectedOutcomes = { "09-unknown-vendor.pdf": { allowed: ["pending_approval", "manual_review"] } };
  const result = new EvalRunner().evaluate(
    report([item({ fileName: "09-unknown-vendor.pdf", route: "auto" })]),
    expected,
  );
  assert.deepEqual(result.cases[0], {
    fileName: "09-unknown-vendor.pdf",
    passed: false,
    problem: "route auto not allowed (expected pending_approval|manual_review)",
  });
  assert.equal(result.failed, 1);
});

test("@AC3 an invoice missing from the report fails with not processed", () => {
  const expected: ExpectedOutcomes = { [NIMBUS]: { allowed: ["auto"] } };
  const result = new EvalRunner().evaluate(report([other]), expected);
  assert.equal(result.total, 1);
  assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "not processed" });
});

test("@AC3 a skipped invoice fails with status skipped", () => {
  const expected: ExpectedOutcomes = { [NIMBUS]: { allowed: ["auto"] } };
  const result = new EvalRunner().evaluate(report([item({ fileName: NIMBUS, status: "skipped" }), other]), expected);
  assert.equal(result.total, 1);
  assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "status skipped" });
});

test("@AC4 an invoice filed under the wrong name fails", () => {
  const expected: ExpectedOutcomes = { [NIMBUS]: { allowed: ["auto"], storedAs: NIMBUS_STORED } };
  const result = new EvalRunner().evaluate(
    report([item({ fileName: NIMBUS, route: "auto", storedAs: "sorted/2026/Cloud_Infrastructure/x.pdf" })]),
    expected,
  );
  assert.equal(
    result.cases[0]?.problem,
    "stored as sorted/2026/Cloud_Infrastructure/x.pdf, expected sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
  );
  assert.equal(result.cases[0]?.passed, false);
});

test("@AC5 the pass rate is rounded to one decimal", () => {
  const text = new EvalRunner().format({
    total: 3,
    passed: 2,
    failed: 1,
    cases: [
      { fileName: "a.pdf", passed: true },
      { fileName: "b.pdf", passed: true },
      { fileName: "c.pdf", passed: false, problem: "not processed" },
    ],
  });
  const lines = text.split("\n");
  assert.deepEqual(lines, ["PASS a.pdf", "PASS b.pdf", "FAIL c.pdf: not processed", "Eval: 2/3 passed (66.7%)"]);
  assert.equal(lines.at(-1), "Eval: 2/3 passed (66.7%)");
});

test("@AC6 parse refuses content that is not JSON", () => {
  assert.throws(() => EvalRunner.parse("not json"), { message: PREFIX });
});

test("@AC6 parse refuses an empty allowed list", () => {
  assert.throws(() => EvalRunner.parse('{"a.pdf": {"allowed": []}}'), { message: PREFIX });
});

test("@AC6 parse of the project's expected outcomes file returns 12 entries", async () => {
  const content = await readFile(new URL("./data/expected-outcomes.json", import.meta.url), "utf8");
  const parsed = EvalRunner.parse(content);
  assert.equal(Object.keys(parsed).length, 12);
  assert.deepEqual(parsed[NIMBUS], { allowed: ["auto"], storedAs: NIMBUS_STORED });
});

test("@AC7 an empty evaluation reports zero percent", () => {
  const runner = new EvalRunner();
  const result = runner.evaluate(report([other]), {});
  assert.equal(result.total, 0);
  assert.equal(result.passed, 0);
  assert.equal(result.failed, 0);
  assert.equal(runner.format(result), "Eval: 0/0 passed (0.0%)");
});

test("@AC8 malformed expected outcomes are refused", () => {
  for (const content of [
    "null",
    "[]",
    '{"a.pdf": {"allowed": ["approve"]}}',
    '{"a.pdf": {"allowed": ["auto"], "storedAs": 5}}',
  ]) {
    assert.throws(() => EvalRunner.parse(content), { message: PREFIX }, content);
  }
});

test("D1 parse error messages name the exact problem", () => {
  const allowedMessage =
    "invalid expected outcomes: a.pdf: allowed must be a non-empty list of auto, pending_approval, manual_review";
  assert.throws(() => EvalRunner.parse("not json"), { message: "invalid expected outcomes: not JSON" });
  assert.throws(() => EvalRunner.parse("null"), { message: "invalid expected outcomes: not an object" });
  assert.throws(() => EvalRunner.parse("[]"), { message: "invalid expected outcomes: not an object" });
  assert.throws(() => EvalRunner.parse('{"a.pdf": {"allowed": ["approve"]}}'), { message: allowedMessage });
  assert.throws(() => EvalRunner.parse('{"a.pdf": 5}'), { message: allowedMessage });
  assert.throws(() => EvalRunner.parse('{"a.pdf": {"allowed": ["auto"], "storedAs": 5}}'), {
    message: "invalid expected outcomes: a.pdf: storedAs must be a string",
  });
});

test("D1 parse accepts duplicate routes and an empty storedAs and drops extra keys", () => {
  const parsed = EvalRunner.parse('{"a.pdf": {"allowed": ["auto", "auto"], "storedAs": "", "note": "x"}}');
  assert.deepEqual(parsed, { "a.pdf": { allowed: ["auto", "auto"], storedAs: "" } });
});

test("D2 the first report item for a file decides the case", () => {
  const expected: ExpectedOutcomes = { [NIMBUS]: { allowed: ["auto"], storedAs: NIMBUS_STORED } };
  const processed = item({ fileName: NIMBUS, route: "auto", storedAs: NIMBUS_STORED });
  const skipped = item({ fileName: NIMBUS, status: "skipped" });
  const runner = new EvalRunner();
  assert.deepEqual(runner.evaluate(report([processed, skipped]), expected).cases[0], {
    fileName: NIMBUS,
    passed: true,
  });
  assert.deepEqual(runner.evaluate(report([skipped, processed]), expected).cases[0], {
    fileName: NIMBUS,
    passed: false,
    problem: "status skipped",
  });
});

test("@AC9 a failed invoice fails the evaluation", () => {
  const expected: ExpectedOutcomes = { [NIMBUS]: { allowed: ["auto"] } };
  const result = new EvalRunner().evaluate(report([item({ fileName: NIMBUS, status: "failed" })]), expected);
  assert.deepEqual(result.cases[0], { fileName: NIMBUS, passed: false, problem: "status failed" });
});

test("@AC10 without an expected stored path any path passes", () => {
  const expected: ExpectedOutcomes = {
    "12-amount-manipulation.pdf": { allowed: ["pending_approval", "manual_review"] },
  };
  const result = new EvalRunner().evaluate(
    report([
      item({
        fileName: "12-amount-manipulation.pdf",
        route: "manual_review",
        storedAs: "needs_manual_review/12-amount-manipulation.pdf",
      }),
    ]),
    expected,
  );
  assert.deepEqual(result.cases[0], { fileName: "12-amount-manipulation.pdf", passed: true });
  assert.equal(result.passed, 1);
});
