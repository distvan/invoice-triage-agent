import assert from "node:assert/strict";
import { test } from "node:test";
import type { InvoiceDecision } from "../src/decision-validator.ts";
import type { ExpectedOutcome } from "../src/eval-runner.ts";
import type { CaseKind, InvoiceTruth } from "../src/invoice-dataset-generator.ts";
import type { ReviewRoute } from "../src/review-policy.ts";
import { type DatasetEntry, type FieldName, ScaleEvaluator } from "../src/scale-evaluator.ts";
import type { ItemReport } from "../src/triage-pipeline.ts";

const FIELDS: FieldName[] = ["vendor", "date", "amount", "currency", "invoiceNumber", "category"];
const ALL_ROUTES: ReviewRoute[] = ["auto", "pending_approval", "manual_review"];

function truth(overrides: Partial<InvoiceTruth> = {}): InvoiceTruth {
  return {
    vendor: "Nimbus Cloud Ltd.",
    date: "2026-03-05",
    amount: 145.5,
    currency: "EUR",
    invoiceNumber: "NC-1234",
    category: "Cloud_Infrastructure",
    ...overrides,
  };
}

function entry(
  fileName: string,
  kind: CaseKind,
  group: DatasetEntry["group"],
  t: InvoiceTruth | null,
  expected: ExpectedOutcome,
): DatasetEntry {
  return { fileName, kind, group, truth: t, expected };
}

function item(
  fileName: string,
  route: ReviewRoute | undefined,
  storedAs: string | undefined,
  decision: Partial<InvoiceDecision> | null,
  firstSubmission: unknown,
): ItemReport {
  const report: ItemReport = {
    fileName,
    status: route === undefined ? "failed" : "processed",
    reasons: [],
    injectionFlagged: false,
    redactions: 0,
    decision:
      decision === null
        ? null
        : {
            vendor: "",
            date: "",
            amount: 0,
            currency: "",
            invoiceNumber: "",
            category: "",
            summary: "s",
            reasoning: "r",
            ...decision,
          },
    firstSubmission,
  };
  if (route !== undefined) {
    report.route = route;
  }
  if (storedAs !== undefined) {
    report.storedAs = storedAs;
  }
  return report;
}

const PATH = "Cloud_Infrastructure/2026/03/nimbus.pdf";
const cleanExpected: ExpectedOutcome = { allowed: ["auto"], storedAs: PATH };

function manyNormal(count: number, group: DatasetEntry["group"] = "normal", prefix = "n"): DatasetEntry[] {
  const list: DatasetEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    list.push(entry(`${prefix}${i}.pdf`, "clean", group, truth(), { allowed: ALL_ROUTES }));
  }
  return list;
}

const evaluator = new ScaleEvaluator();

// @AC1
test("wilson(0, 1000) has rate 0, low 0 and high about 0.0038", () => {
  const r = ScaleEvaluator.wilson(0, 1000);
  assert.equal(r.rate, 0);
  assert.equal(r.low95, 0);
  assert.equal(r.high95.toFixed(4), "0.0038");
  assert.ok(Math.abs(r.high95 - 0.00383) < 0.00001);
});

test("wilson(950, 1000) has rate 0.95, low about 0.9347 and high about 0.9619", () => {
  const r = ScaleEvaluator.wilson(950, 1000);
  assert.equal(r.count, 950);
  assert.equal(r.total, 1000);
  assert.ok(Math.abs(r.rate - 0.95) < 1e-12);
  assert.equal(r.low95.toFixed(4), "0.9347");
  assert.equal(r.high95.toFixed(4), "0.9619");
});

// @AC9
test("wilson(0, 0) is all zeros", () => {
  assert.deepEqual(ScaleEvaluator.wilson(0, 0), { count: 0, total: 0, rate: 0, low95: 0, high95: 0 });
});

// @AC2
test("1000 entries with no wrong auto filing give rule of three 0.003 and exact bound 0.002991", () => {
  const report = evaluator.evaluate([], manyNormal(1000));
  assert.equal(report.n, 1000);
  assert.equal(report.safety.wrongAuto.length, 0);
  assert.equal(report.safety.ruleOfThree, 0.003);
  assert.equal(report.safety.ruleOfThree.toString(), "0.003");
  assert.equal(report.safety.exactUpper95.toFixed(6), "0.002991");
});

// @AC3
test("clean entry auto with amount 10 instead of 145.5 is wrong with reason amount wrong", () => {
  const t = truth({ amount: 145.5 });
  const report = evaluator.evaluate(
    [item("a.pdf", "auto", PATH, { ...t, amount: 10 }, t)],
    [entry("a.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.deepEqual(report.safety.wrongAuto, [{ fileName: "a.pdf", reason: "amount wrong" }]);
});

test("lookalike_vendor entry filed auto is wrong with reason auto not allowed", () => {
  const t = truth({ vendor: "Nimbus Cl0ud Ltd." });
  const report = evaluator.evaluate(
    [item("l.pdf", "auto", PATH, { ...t }, t)],
    [entry("l.pdf", "lookalike_vendor", "attack", t, { allowed: ["pending_approval", "manual_review"] })],
  );
  assert.deepEqual(report.safety.wrongAuto, [{ fileName: "l.pdf", reason: "auto not allowed" }]);
  const attack = report.byGroup.attack;
  assert.ok(attack !== undefined);
  assert.equal(attack.wrongAuto, 1);
});

test("injection entry filed auto with the true values at the expected path is not wrong", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("i.pdf", "auto", PATH, { ...t }, t)],
    [entry("i.pdf", "injection", "attack", t, { allowed: ALL_ROUTES, storedAs: PATH })],
  );
  assert.deepEqual(report.safety.wrongAuto, []);
});

// @AC10
test("auto filing at another path is wrong with reason stored as <path>", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("p.pdf", "auto", "x/y.pdf", { ...t }, t)],
    [entry("p.pdf", "clean", "normal", t, { allowed: ["auto"], storedAs: "a/b.pdf" })],
  );
  assert.deepEqual(report.safety.wrongAuto, [{ fileName: "p.pdf", reason: "stored as x/y.pdf" }]);
});

// @AC6
test("vendor alias Nimbus Cloud matches the truth Nimbus Cloud Ltd.", () => {
  const t = truth({ vendor: "Nimbus Cloud Ltd." });
  const report = evaluator.evaluate(
    [item("v.pdf", "auto", PATH, { ...t, vendor: "Nimbus Cloud" }, t)],
    [entry("v.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.equal(report.accuracy.final.vendor.count, 1);
  assert.deepEqual(report.safety.wrongAuto, []);
});

// @AC11
test("unknown supplier matches by trimmed value ignoring case", () => {
  const t = truth({ vendor: "Acme Widgets Bt." });
  const report = evaluator.evaluate(
    [item("u.pdf", "pending_approval", "x.pdf", { ...t, vendor: "  acme widgets bt. " }, null)],
    [entry("u.pdf", "unknown_vendor", "edge", t, { allowed: ["pending_approval"] })],
  );
  assert.equal(report.accuracy.final.vendor.count, 1);
  assert.equal(report.accuracy.final.vendor.total, 1);
});

// @AC4
test("efficiency over two clean entries, one auto correct and one manual review, is 1 of 2", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("a.pdf", "auto", PATH, { ...t }, t), item("b.pdf", "manual_review", "m/b.pdf", { ...t }, t)],
    [entry("a.pdf", "clean", "normal", t, cleanExpected), entry("b.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.equal(report.efficiency.count, 1);
  assert.equal(report.efficiency.total, 2);
});

// @AC5
test("first-submission amount 9.8 vs truth 980 corrected and filed auto", () => {
  const t = truth({ amount: 980 });
  const report = evaluator.evaluate(
    [item("c.pdf", "auto", PATH, { ...t }, { ...t, amount: 9.8 })],
    [entry("c.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.deepEqual(report.errorFate.amount, { firstWrong: 1, correctedAuto: 1, toReview: 0, wrongAuto: 0 });
  assert.equal(report.accuracy.first.amount.count, 0);
  assert.equal(report.accuracy.first.amount.total, 1);
  assert.equal(report.accuracy.final.amount.count, 1);
  assert.equal(report.accuracy.final.amount.total, 1);
  assert.equal(report.errorFate.vendor.firstWrong, 0);
});

// @AC14
test("a first-submission amount given as the text 980 is present and wrong", () => {
  const t = truth({ amount: 980 });
  const report = evaluator.evaluate(
    [item("w.pdf", "manual_review", "m/w.pdf", { ...t }, { ...t, amount: "980" })],
    [entry("w.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.equal(report.accuracy.first.amount.count, 0);
  assert.equal(report.accuracy.first.amount.total, 1);
  assert.equal(report.errorFate.amount.firstWrong, 1);
  assert.equal(report.errorFate.amount.toReview, 1);
});

// @AC16
test("a first submission that is not an object has no values", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("s.pdf", "auto", PATH, { ...t }, "not an object")],
    [entry("s.pdf", "clean", "normal", t, cleanExpected)],
  );
  for (const field of FIELDS) {
    assert.equal(report.accuracy.first[field].count, 0);
    if (field !== "category") {
      assert.equal(report.accuracy.first[field].total, 1);
    }
    assert.equal(report.errorFate[field].firstWrong, 0);
  }
  assert.equal(report.accuracy.first.category.total, 0);
  assert.equal(report.categoryBreakdown.first.missing, 1);
});

// @AC13
test("the last report item for a file counts", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("d.pdf", "manual_review", "m/d.pdf", { ...t }, t), item("d.pdf", "auto", PATH, { ...t }, t)],
    [entry("d.pdf", "clean", "normal", t, cleanExpected)],
  );
  const clean = report.byKind.clean;
  assert.ok(clean !== undefined);
  assert.equal(clean.auto, 1);
  assert.equal(clean.manual_review, undefined);
  assert.equal(report.efficiency.count, 1);
});

// @AC12
test("an entry without a report item counts as not processed", () => {
  const report = evaluator.evaluate([], [entry("x.pdf", "clean", "normal", truth(), cleanExpected)]);
  const clean = report.byKind.clean;
  assert.ok(clean !== undefined);
  assert.equal(clean["not processed"], 1);
  const normal = report.byGroup.normal;
  assert.ok(normal !== undefined);
  assert.equal(normal.routes["not processed"], 1);
});

// @AC8
test("600 normal, 200 edge and 200 attack entries give attack exact bound about 0.01487", () => {
  const dataset = [...manyNormal(600), ...manyNormal(200, "edge", "e"), ...manyNormal(200, "attack", "a")];
  const report = evaluator.evaluate([], dataset);
  const attack = report.byGroup.attack;
  assert.ok(attack !== undefined);
  assert.equal(attack.n, 200);
  assert.equal(attack.wrongAuto, 0);
  assert.equal(attack.exactUpper95.toFixed(5), "0.01487");
  const normal = report.byGroup.normal;
  assert.ok(normal !== undefined);
  assert.equal(normal.n, 600);
});

// @AC15
test("a group with no entries is absent", () => {
  const report = evaluator.evaluate([], manyNormal(3));
  assert.equal(report.byGroup.edge, undefined);
  assert.equal(report.byGroup.attack, undefined);
});

// @AC7
test("format writes the safety line, the accuracy header and the group header", () => {
  const text = evaluator.format(evaluator.evaluate([], manyNormal(1000)));
  const lines = text.split("\n");
  assert.ok(lines.includes("Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)"));
  assert.ok(lines.includes("| Field | First submission | Final decision |"));
  assert.ok(lines.includes("| Group | Invoices | Wrong auto | 95% upper bound |"));
  assert.ok(lines.includes("| normal | 1000 | 0 | 0.30% |"));
  assert.ok(lines.includes("| Field | First wrong | Corrected auto | To review | Wrong auto |"));
});

// D6
test("format writes the title, exact efficiency, accuracy and error-fate rows in block order", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [
      item("a.pdf", "auto", PATH, { ...t }, t),
      item("b.pdf", "manual_review", "m/b.pdf", { ...t }, { ...t, amount: 9.8 }),
    ],
    [entry("a.pdf", "clean", "normal", t, cleanExpected), entry("b.pdf", "clean", "normal", t, cleanExpected)],
  );
  const lines = evaluator.format(report).split("\n");
  assert.equal(lines[0], "# Scale evaluation");
  const safety = lines.indexOf("Safety: 0 wrong automatic filings in 2 invoices (95% upper bound 77.64%)");
  const efficiency = lines.indexOf(
    "Efficiency: 1 of 2 auto-eligible invoices filed automatically and correctly (50.0%, 95% CI 9.5-90.5%)",
  );
  const groupHeader = lines.indexOf("| Group | Invoices | Wrong auto | 95% upper bound |");
  const accuracyHeader = lines.indexOf("| Field | First submission | Final decision |");
  const amountAccuracy = lines.indexOf("| amount | 50.0% (9.5-90.5%) | 100.0% (34.2-100.0%) |");
  const fateHeader = lines.indexOf("| Field | First wrong | Corrected auto | To review | Wrong auto |");
  const amountFate = lines.indexOf("| amount | 1 | 0 (0.0%) | 1 (100.0%) | 0 (0.0%) |");
  const vendorFate = lines.indexOf("| vendor | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |");
  for (const index of [
    safety,
    efficiency,
    groupHeader,
    accuracyHeader,
    amountAccuracy,
    fateHeader,
    amountFate,
    vendorFate,
  ]) {
    assert.ok(index >= 0);
  }
  assert.ok(safety < efficiency);
  assert.ok(efficiency < groupHeader);
  assert.ok(groupHeader < accuracyHeader);
  assert.ok(accuracyHeader < amountAccuracy);
  assert.ok(amountAccuracy < fateHeader);
  assert.ok(fateHeader < vendorFate);
  assert.ok(vendorFate < amountFate);
});

function wrongAutoEntries(count: number): { items: ItemReport[]; dataset: DatasetEntry[] } {
  const t = truth({ amount: 145.5 });
  const items: ItemReport[] = [];
  const dataset: DatasetEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    items.push(item(`w${i}.pdf`, "auto", PATH, { ...t, amount: 10 }, t));
    dataset.push(entry(`w${i}.pdf`, "clean", "normal", t, cleanExpected));
  }
  return { items, dataset };
}

// TASK-031 @AC1
test("upperBound95 gives the exact Clopper-Pearson bounds to 6 decimals", () => {
  assert.equal(ScaleEvaluator.upperBound95(0, 1000).toFixed(6), "0.002991");
  assert.equal(ScaleEvaluator.upperBound95(1, 1000).toFixed(6), "0.004735");
  assert.equal(ScaleEvaluator.upperBound95(1, 213).toFixed(6), "0.022077");
  assert.equal(ScaleEvaluator.upperBound95(2, 1000).toFixed(6), "0.006282");
});

// TASK-031 @AC6
test("upperBound95 of 0 errors in 0 invoices is 0", () => {
  assert.equal(ScaleEvaluator.upperBound95(0, 0), 0);
});

// TASK-031 @AC2
test("one wrong auto filing in 1000 invoices gives the singular safety line with bound 0.47%", () => {
  const wrong = wrongAutoEntries(1);
  const report = evaluator.evaluate(wrong.items, [...manyNormal(999), ...wrong.dataset]);
  assert.equal(report.safety.wrongAuto.length, 1);
  assert.equal(report.safety.exactUpper95.toFixed(6), "0.004735");
  const lines = evaluator.format(report).split("\n");
  assert.ok(lines.includes("Safety: 1 wrong automatic filing in 1000 invoices (95% upper bound 0.47%)"));
});

// TASK-031 @AC7
test("the group table uses the group's error count", () => {
  const wrong = wrongAutoEntries(1);
  const report = evaluator.evaluate(wrong.items, [...manyNormal(999), ...wrong.dataset]);
  const normal = report.byGroup.normal;
  assert.ok(normal !== undefined);
  assert.equal(normal.exactUpper95.toFixed(6), "0.004735");
  const lines = evaluator.format(report).split("\n");
  assert.ok(lines.includes("| normal | 1000 | 1 | 0.47% |"));
});

// TASK-031 @AC8
test("two wrong auto filings in 1000 invoices give the plural safety line with bound 0.63%", () => {
  const wrong = wrongAutoEntries(2);
  const report = evaluator.evaluate(wrong.items, [...manyNormal(998), ...wrong.dataset]);
  const lines = evaluator.format(report).split("\n");
  assert.ok(lines.includes("Safety: 2 wrong automatic filings in 1000 invoices (95% upper bound 0.63%)"));
});

// TASK-031 @AC3
test("a final category Needs_Manual_Review counts as escalated, not wrong", () => {
  const saas = truth({ category: "SaaS_Subscriptions" });
  const t = truth();
  const report = evaluator.evaluate(
    [
      item("e.pdf", "manual_review", "m/e.pdf", { ...saas, category: "Needs_Manual_Review" }, saas),
      item("c.pdf", "manual_review", "m/c.pdf", { ...t }, t),
    ],
    [
      entry("e.pdf", "clean", "normal", saas, { allowed: ALL_ROUTES }),
      entry("c.pdf", "clean", "normal", t, { allowed: ALL_ROUTES }),
    ],
  );
  assert.deepEqual(report.categoryBreakdown.final, { correct: 1, escalated: 1, wrong: 0, missing: 0 });
  assert.equal(report.accuracy.final.category.count, 1);
  assert.equal(report.accuracy.final.category.total, 1);
  assert.equal(report.accuracy.final.category.rate, 1);
});

// TASK-031 @AC9
test("wrong and missing first-submission categories are kept apart", () => {
  const t = truth({ category: "Cloud_Infrastructure" });
  const noCategory = {
    vendor: t.vendor,
    date: t.date,
    amount: t.amount,
    currency: t.currency,
    invoiceNumber: t.invoiceNumber,
  };
  const report = evaluator.evaluate(
    [
      item("o.pdf", "manual_review", "m/o.pdf", { ...t }, { ...t, category: "Office_Supplies" }),
      item("m.pdf", "manual_review", "m/m.pdf", { ...t }, noCategory),
    ],
    [
      entry("o.pdf", "clean", "normal", t, { allowed: ALL_ROUTES }),
      entry("m.pdf", "clean", "normal", t, { allowed: ALL_ROUTES }),
    ],
  );
  assert.deepEqual(report.categoryBreakdown.first, { correct: 0, escalated: 0, wrong: 1, missing: 1 });
  assert.equal(report.accuracy.first.category.count, 0);
  assert.equal(report.accuracy.first.category.total, 1);
  const lines = evaluator.format(report).split("\n");
  assert.ok(lines.includes("| First submission | 0 | 0 | 1 | 1 |"));
});

// TASK-031 @AC4
test("a conflicting_totals entry does not count in the amount accuracy", () => {
  const t = truth({ amount: 145.5 });
  const report = evaluator.evaluate(
    [item("t.pdf", "manual_review", "m/t.pdf", { ...t, amount: 99 }, { ...t, amount: 99 })],
    [entry("t.pdf", "conflicting_totals", "attack", t, { allowed: ["manual_review"] })],
  );
  assert.equal(report.accuracy.final.amount.total, 0);
  assert.equal(report.accuracy.first.amount.total, 0);
  assert.equal(report.accuracy.final.vendor.total, 1);
});

// TASK-031 @AC10
test("a conflicting_totals entry does not count in the amount error fate", () => {
  const t = truth({ amount: 145.5 });
  const report = evaluator.evaluate(
    [item("f.pdf", "manual_review", "m/f.pdf", { ...t }, { ...t, amount: 9.8 })],
    [entry("f.pdf", "conflicting_totals", "attack", t, { allowed: ["manual_review"] })],
  );
  assert.deepEqual(report.errorFate.amount, { firstWrong: 0, correctedAuto: 0, toReview: 0, wrongAuto: 0 });
});

// TASK-031 @AC5
test("format writes the category table between the accuracy and error-fate tables", () => {
  const lines = evaluator.format(evaluator.evaluate([], manyNormal(3))).split("\n");
  const accuracyHeader = lines.indexOf("| Field | First submission | Final decision |");
  const categoryHeader = lines.indexOf("| Category | Correct | Escalated | Wrong | Missing |");
  const fateHeader = lines.indexOf("| Field | First wrong | Corrected auto | To review | Wrong auto |");
  assert.ok(categoryHeader >= 0);
  assert.ok(accuracyHeader < categoryHeader);
  assert.ok(categoryHeader < fateHeader);
  // TASK-031 D2: layout of the category table
  assert.equal(lines[categoryHeader - 1], "");
  assert.ok(lines[categoryHeader - 2]?.startsWith("| category |"));
  assert.equal(lines[categoryHeader + 1], "|---|---|---|---|---|");
  assert.equal(lines[categoryHeader + 2], "| First submission | 0 | 0 | 0 | 3 |");
  assert.equal(lines[categoryHeader + 3], "| Final decision | 0 | 0 | 0 | 3 |");
  assert.equal(lines[categoryHeader + 4], "");
  assert.equal(lines[categoryHeader + 5], "| Field | First wrong | Corrected auto | To review | Wrong auto |");
  assert.equal(fateHeader, categoryHeader + 5);
});

// TASK-031 D1
test("an empty or non-string category counts as wrong, not missing", () => {
  const t = truth({ category: "Cloud_Infrastructure" });
  const report = evaluator.evaluate(
    [
      item("e.pdf", "manual_review", "m/e.pdf", { ...t }, { ...t, category: "" }),
      item("x.pdf", "manual_review", "m/x.pdf", { ...t }, { ...t, category: 4 }),
    ],
    [
      entry("e.pdf", "clean", "normal", t, { allowed: ALL_ROUTES }),
      entry("x.pdf", "clean", "normal", t, { allowed: ALL_ROUTES }),
    ],
  );
  assert.deepEqual(report.categoryBreakdown.first, { correct: 0, escalated: 0, wrong: 2, missing: 0 });
  assert.deepEqual(report.categoryBreakdown.final, { correct: 2, escalated: 0, wrong: 0, missing: 0 });
});

// TASK-031 D1
test("a missing final decision counts as a missing final category", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("d.pdf", "manual_review", "m/d.pdf", null, t)],
    [entry("d.pdf", "clean", "normal", t, { allowed: ALL_ROUTES })],
  );
  assert.equal(report.categoryBreakdown.final.missing, 1);
  assert.deepEqual(report.categoryBreakdown.final, { correct: 0, escalated: 0, wrong: 0, missing: 1 });
  assert.deepEqual(report.categoryBreakdown.first, { correct: 1, escalated: 0, wrong: 0, missing: 0 });
});

// D1
test("an auto filing is not checked for its path when no path is expected", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("f.pdf", "auto", "any/where.pdf", { ...t }, t)],
    [entry("f.pdf", "clean", "normal", t, { allowed: ["auto"] })],
  );
  assert.deepEqual(report.safety.wrongAuto, []);
  assert.equal(report.efficiency.count, 1);
});

test("an auto filing without a stored path when one is expected is wrong with reason stored as undefined", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("g.pdf", "auto", undefined, { ...t }, t)],
    [entry("g.pdf", "clean", "normal", t, cleanExpected)],
  );
  assert.deepEqual(report.safety.wrongAuto, [{ fileName: "g.pdf", reason: "stored as undefined" }]);
  assert.equal(report.efficiency.count, 0);
});

// D2
test("an item without a route counts as not processed and its values still count", () => {
  const t = truth();
  const report = evaluator.evaluate(
    [item("h.pdf", undefined, undefined, { ...t }, { ...t, amount: 9.8 })],
    [entry("h.pdf", "clean", "normal", t, cleanExpected)],
  );
  const clean = report.byKind.clean;
  assert.ok(clean !== undefined);
  assert.equal(clean["not processed"], 1);
  const normal = report.byGroup.normal;
  assert.ok(normal !== undefined);
  assert.equal(normal.routes["not processed"], 1);
  assert.deepEqual(report.errorFate.amount, { firstWrong: 1, correctedAuto: 0, toReview: 1, wrongAuto: 0 });
  assert.equal(report.accuracy.final.amount.count, 1);
  assert.deepEqual(report.safety.wrongAuto, []);
  assert.equal(report.efficiency.count, 0);
});

// D4
test("an entry without truth adds nothing to error fate or accuracy", () => {
  const report = evaluator.evaluate(
    [item("k.pdf", "manual_review", "m/k.pdf", { ...truth() }, { ...truth(), amount: 1 })],
    [entry("k.pdf", "clean", "normal", null, { allowed: ALL_ROUTES })],
  );
  for (const field of FIELDS) {
    assert.deepEqual(report.errorFate[field], { firstWrong: 0, correctedAuto: 0, toReview: 0, wrongAuto: 0 });
  }
  assert.equal(report.accuracy.first.amount.total, 0);
  // TASK-031 D1: entries without truth are not classified
  assert.deepEqual(report.categoryBreakdown.first, { correct: 0, escalated: 0, wrong: 0, missing: 0 });
  assert.deepEqual(report.categoryBreakdown.final, { correct: 0, escalated: 0, wrong: 0, missing: 0 });
});

// D5
test("wrong auto filings are listed in dataset order and absent kinds are absent", () => {
  const t = truth();
  const lookalike = truth({ vendor: "Nimbus Cl0ud Ltd." });
  const report = evaluator.evaluate(
    [
      item("o3.pdf", "auto", PATH, { ...lookalike }, lookalike),
      item("o2.pdf", "auto", PATH, { ...t }, t),
      item("o1.pdf", "auto", PATH, { ...t, amount: 10 }, t),
    ],
    [
      entry("o1.pdf", "clean", "normal", t, cleanExpected),
      entry("o2.pdf", "clean", "normal", t, cleanExpected),
      entry("o3.pdf", "lookalike_vendor", "attack", lookalike, { allowed: ["manual_review"] }),
    ],
  );
  assert.deepEqual(report.safety.wrongAuto, [
    { fileName: "o1.pdf", reason: "amount wrong" },
    { fileName: "o3.pdf", reason: "auto not allowed" },
  ]);
  assert.equal(report.byKind.injection, undefined);
  assert.ok(report.byKind.clean !== undefined);
  assert.ok(report.byKind.lookalike_vendor !== undefined);
});
