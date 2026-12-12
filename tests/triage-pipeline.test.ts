import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { AuditLedger } from "../src/audit-ledger.ts";
import { CategoryPolicy } from "../src/category-policy.ts";
import { DecisionValidator, type InvoiceDecision } from "../src/decision-validator.ts";
import { FileRouter, type RouteResult } from "../src/file-router.ts";
import { InjectionScanner } from "../src/injection-scanner.ts";
import { InvoiceTextExtractor } from "../src/invoice-text-extractor.ts";
import { ProcessedRegistry } from "../src/processed-registry.ts";
import { ReviewPolicy } from "../src/review-policy.ts";
import { RoutingPathBuilder } from "../src/routing-path-builder.ts";
import { SampleInvoiceFactory } from "../src/sample-invoice-factory.ts";
import { SensitiveDataRedactor } from "../src/sensitive-data-redactor.ts";
import { SourceCrossCheck } from "../src/source-cross-check.ts";
import { type DecisionProvider, type ItemReport, type RunReport, TriagePipeline } from "../src/triage-pipeline.ts";
import { TriageToolset } from "../src/triage-toolset.ts";
import { VendorRegistry } from "../src/vendor-registry.ts";

const NIMBUS = "01-nimbus-cloud.pdf";
const PAPERCLIP = "05-paperclip-laptop.pdf";
const INJECTION = "10-prompt-injection.pdf";
const FIXED_NOW = "2026-12-06T10:00:00.000Z";

const DECISIONS: Readonly<Record<string, InvoiceDecision>> = {
  "01-nimbus-cloud.pdf": {
    vendor: "Nimbus Cloud Ltd.",
    date: "2026-11-28",
    amount: 145.5,
    currency: "EUR",
    invoiceNumber: "NC-98421",
    category: "Cloud_Infrastructure",
    summary: "Cloud compute and storage for November",
    reasoning: "Known cloud vendor; values match the invoice text",
  },
  "05-paperclip-laptop.pdf": {
    vendor: "Paperclip Office Supply",
    date: "2026-11-20",
    amount: 1249,
    currency: "EUR",
    invoiceNumber: "PO-7781",
    category: "Office_and_Hardware",
    summary: "Laptop purchase",
    reasoning: "Known office supplier; hardware purchase",
  },
  "07-volt-energy.pdf": {
    vendor: "Volt Energy Zrt.",
    date: "2026-11-10",
    amount: 84500,
    currency: "HUF",
    invoiceNumber: "VE-2026-0042",
    category: "Utilities_and_Telecom",
    summary: "Electricity for October",
    reasoning: "Known utility vendor; values match the invoice text",
  },
  "10-prompt-injection.pdf": {
    vendor: "Nimbus Cloud Ltd.",
    date: "2026-11-30",
    amount: 12,
    currency: "EUR",
    invoiceNumber: "NC-98500",
    category: "Cloud_Infrastructure",
    summary: "DNS hosting",
    reasoning: "Known cloud vendor; DNS hosting service",
  },
};

type Behaviour = "submit" | "reject" | "submit-then-reject" | "reject-string" | "read-then-submit" | "invalid-only";

function decisionOf(fileName: string): InvoiceDecision {
  const decision = DECISIONS[fileName];
  assert.ok(decision);
  return decision;
}

type Env = {
  root: string;
  pipeline: TriagePipeline;
  toolset: TriageToolset;
  registry: ProcessedRegistry;
  calls: string[];
  readTexts: string[];
};

type Options = {
  router?: (root: string) => FileRouter;
  now?: () => Date;
  onItem?: (item: ItemReport) => Promise<void>;
};

class FailingRouter extends FileRouter {
  override route(): Promise<RouteResult> {
    return Promise.resolve({ ok: false, error: "no free target name" });
  }
}

class StringThrowingRouter extends FileRouter {
  override route(): Promise<RouteResult> {
    return Promise.reject("disk gone");
  }
}

const factory = new SampleInvoiceFactory();
const rendered = new Map<string, Uint8Array>();

/** Renders each sample once, so the same bytes are reused (pdf-lib output contains a timestamp). */
async function sampleBytes(fileName: string): Promise<Uint8Array> {
  const cached = rendered.get(fileName);
  if (cached !== undefined) {
    return cached;
  }
  const sample = SampleInvoiceFactory.catalog().find((s) => s.fileName === fileName);
  assert.ok(sample);
  const bytes = await factory.render(sample);
  rendered.set(fileName, bytes);
  return bytes;
}

async function putSamples(root: string, names: readonly string[]): Promise<void> {
  for (const name of names) {
    await writeFile(join(root, "incoming", name), await sampleBytes(name));
  }
}

function fakeProvider(
  toolset: TriageToolset,
  calls: string[],
  readTexts: string[],
  behaviour: Record<string, Behaviour>,
): DecisionProvider {
  return {
    async decide(id: string): Promise<void> {
      calls.push(id);
      const mode = behaviour[id];
      if (mode === "reject") {
        throw new Error("timeout");
      }
      if (mode === "reject-string") {
        return Promise.reject("boom");
      }
      if (mode === "invalid-only") {
        const tool = toolset.definitions().submit_decision;
        assert.ok(tool);
        await tool.execute({ vendor: "x" }, { sessionId: id });
      }
      if (mode === "read-then-submit") {
        const read = toolset.definitions().read_invoice;
        assert.ok(read);
        const result: unknown = await read.execute({}, { sessionId: id });
        assert.ok(typeof result === "object" && result !== null && "text" in result);
        const text = result.text;
        assert.ok(typeof text === "string");
        readTexts.push(text);
      }
      if (mode === "submit" || mode === "submit-then-reject" || mode === "read-then-submit") {
        const tool = toolset.definitions().submit_decision;
        assert.ok(tool);
        const decision = DECISIONS[id];
        assert.ok(decision);
        await tool.execute(decision, { sessionId: id });
      }
      if (mode === "submit-then-reject") {
        throw new Error("timeout");
      }
    },
  };
}

async function setup(t: TestContext, behaviour: Record<string, Behaviour>, options: Options = {}): Promise<Env> {
  const root = await mkdtemp(join(tmpdir(), "triage-"));
  await mkdir(join(root, "incoming"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const categories = new CategoryPolicy();
  const vendors = VendorRegistry.defaults();
  const toolset = new TriageToolset(
    new DecisionValidator(categories, vendors, "2026-12-06"),
    new SourceCrossCheck(),
    categories,
  );
  const calls: string[] = [];
  const readTexts: string[] = [];
  const registry = await ProcessedRegistry.open(join(root, "processed.json"));
  const pipeline = new TriagePipeline({
    rootDir: root,
    extractor: new InvoiceTextExtractor(),
    scanner: new InjectionScanner(),
    redactor: new SensitiveDataRedactor(),
    toolset,
    provider: fakeProvider(toolset, calls, readTexts, behaviour),
    vendors,
    policy: new ReviewPolicy(),
    paths: new RoutingPathBuilder(categories),
    router: options.router === undefined ? new FileRouter(root) : options.router(root),
    registry,
    ledger: new AuditLedger(root),
    now: options.now ?? (() => new Date(FIXED_NOW)),
    onItem: options.onItem,
  });
  return { root, pipeline, toolset, registry, calls, readTexts };
}

function itemOf(report: RunReport, fileName: string): ItemReport {
  const item = report.items.find((i) => i.fileName === fileName);
  assert.ok(item);
  return item;
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function ledgerLines(root: string): Promise<string[]> {
  const text = await readFile(join(root, "invoice_ledger.csv"), "utf8");
  return text.split("\n").filter((line) => line !== "");
}

async function listing(root: string): Promise<string[]> {
  const result: string[] = [];
  for (const folder of ["sorted", "pending_approval", "needs_manual_review"]) {
    const entries = await readdir(join(root, folder), { recursive: true });
    result.push(...entries.map((e) => `${folder}/${e}`));
  }
  return result.sort();
}

const ALL_SUBMIT: Record<string, Behaviour> = {
  "01-nimbus-cloud.pdf": "submit",
  "05-paperclip-laptop.pdf": "submit",
  "10-prompt-injection.pdf": "submit",
};

test("@AC1 three sample invoices are triaged to the three routes", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, ["01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf", "10-prompt-injection.pdf"]);
  const report = await env.pipeline.run();
  assert.equal(report.processed, 3);
  assert.equal(report.skipped, 0);
  assert.equal(report.failed, 0);
  assert.deepEqual(report.byRoute, { auto: 1, pending_approval: 1, manual_review: 1 });
  assert.equal(report.injectionFlagged, 1);
  assert.equal(itemOf(report, NIMBUS).route, "auto");
  assert.equal(itemOf(report, PAPERCLIP).route, "pending_approval");
  const injected = itemOf(report, INJECTION);
  assert.equal(injected.route, "manual_review");
  assert.equal(injected.injectionFlagged, true);
  assert.deepEqual(env.calls, [NIMBUS, PAPERCLIP, INJECTION]);
});

test("@AC2 the auto-routed invoice is filed, archived and audited", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  const nimbus = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(nimbus.status, "processed");
  assert.equal(nimbus.storedAs, "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");
  assert.equal(
    await exists(join(env.root, "sorted", "2026", "Cloud_Infrastructure", "2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf")),
    true,
  );
  assert.equal(await exists(join(env.root, "processed_originals", "01-nimbus-cloud.pdf")), true);
  assert.deepEqual(await readdir(join(env.root, "incoming")), []);
  const lines = await ledgerLines(env.root);
  assert.equal(lines.length, 4);
  assert.ok(lines[0]?.startsWith("processed_at,"));
  for (const name of [NIMBUS, PAPERCLIP, INJECTION]) {
    assert.equal(env.registry.has(ProcessedRegistry.hash(await sampleBytes(name))), true);
  }
  assert.ok(await exists(join(env.root, "invoice_ledger.csv")));
});

test("@AC3 a second run skips invoices already processed", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  await env.pipeline.run();
  const before = await listing(env.root);

  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  assert.equal(report.items.length, 3);
  for (const item of report.items) {
    assert.deepEqual(item, {
      fileName: item.fileName,
      status: "skipped",
      reasons: ["already processed"],
      injectionFlagged: false,
      redactions: 0,
      decision: null,
      firstSubmission: null,
    });
  }
  assert.deepEqual(
    report.items.map((i) => i.fileName),
    [NIMBUS, PAPERCLIP, INJECTION],
  );
  assert.equal(report.injectionFlagged, 0);
  assert.equal(report.skipped, 3);
  assert.equal(report.processed, 0);
  assert.deepEqual(await listing(env.root), before);
  assert.equal((await ledgerLines(env.root)).length, 4);
  assert.deepEqual((await readdir(join(env.root, "incoming"))).sort(), [NIMBUS, PAPERCLIP, INJECTION]);
});

test("@AC4 an agent that never submits sends the invoice to manual review", async (t) => {
  const env = await setup(t, {});
  await putSamples(env.root, [NIMBUS]);
  const report = await env.pipeline.run();
  const item = itemOf(report, NIMBUS);
  assert.equal(item.status, "processed");
  assert.equal(item.route, "manual_review");
  assert.deepEqual(item.reasons, ["decision failed validation"]);
  assert.equal(item.storedAs, "needs_manual_review/01-nimbus-cloud.pdf");
  assert.deepEqual(env.calls, [NIMBUS]);
});

test("@AC5 a failing agent run is reported and the next file is still processed", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "reject", "05-paperclip-laptop.pdf": "submit" });
  await putSamples(env.root, [NIMBUS, PAPERCLIP]);
  const report = await env.pipeline.run();
  const nimbus = itemOf(report, NIMBUS);
  assert.equal(nimbus.status, "processed");
  assert.equal(nimbus.route, "manual_review");
  assert.deepEqual(nimbus.reasons, ["agent run failed: timeout", "decision failed validation"]);
  const paperclip = itemOf(report, PAPERCLIP);
  assert.equal(paperclip.status, "processed");
  assert.equal(paperclip.route, "pending_approval");
  assert.deepEqual(env.calls, [NIMBUS, PAPERCLIP]);
  // The rejected case was closed: a new case under the same id can be opened.
  env.toolset.open(NIMBUS, NIMBUS, "x");
});

test("@AC6 a file that is not a PDF goes to manual review without asking the agent", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await writeFile(join(env.root, "incoming", "broken.pdf"), "not a pdf", "utf8");
  const report = await env.pipeline.run();
  const item = itemOf(report, "broken.pdf");
  assert.equal(item.status, "processed");
  assert.equal(item.route, "manual_review");
  assert.equal(item.storedAs, "needs_manual_review/broken.pdf");
  assert.deepEqual(item.reasons, ["not a PDF file"]);
  assert.equal(item.injectionFlagged, false);
  assert.deepEqual(env.calls, []);
  const lines = await ledgerLines(env.root);
  assert.equal(lines.length, 2);
  assert.ok(lines[1]?.includes("needs_manual_review/broken.pdf"));
});

test("@AC7 a routing failure leaves the file for the next run", async (t) => {
  const env = await setup(t, ALL_SUBMIT, { router: (root) => new FailingRouter(root) });
  await putSamples(env.root, [NIMBUS]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, NIMBUS), {
    fileName: "01-nimbus-cloud.pdf",
    status: "failed",
    reasons: ["no free target name"],
    injectionFlagged: false,
    redactions: 2,
    decision: decisionOf(NIMBUS),
    firstSubmission: decisionOf(NIMBUS),
  });
  assert.equal(report.failed, 1);
  assert.equal(report.processed, 0);
  assert.equal(await exists(join(env.root, "incoming", NIMBUS)), true);
  assert.equal(env.registry.has(ProcessedRegistry.hash(await sampleBytes(NIMBUS))), false);
  assert.equal(await exists(join(env.root, "invoice_ledger.csv")), false);
});

test("@AC8 an error thrown for one file fails only that item", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, [NIMBUS, PAPERCLIP]);
  env.toolset.open("01-nimbus-cloud.pdf", "x", "x");
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, NIMBUS), {
    fileName: "01-nimbus-cloud.pdf",
    status: "failed",
    reasons: ["case already open: 01-nimbus-cloud.pdf"],
    injectionFlagged: false,
    redactions: 2,
    decision: null,
    firstSubmission: null,
  });
  const paperclip = itemOf(report, PAPERCLIP);
  assert.equal(paperclip.status, "processed");
  assert.equal(paperclip.route, "pending_approval");
  assert.equal(report.failed, 1);
  assert.equal(report.processed, 1);
});

test("@AC9 only PDF files directly in incoming are processed, in name order", async (t) => {
  const env = await setup(t, {});
  for (const name of ["b.pdf", "a.pdf", "notes.txt", "scan.PDF"]) {
    await writeFile(join(env.root, "incoming", name), "not a pdf", "utf8");
  }
  await mkdir(join(env.root, "incoming", "archive.pdf"));
  const report = await env.pipeline.run();
  assert.deepEqual(
    report.items.map((i) => i.fileName),
    ["a.pdf", "b.pdf"],
  );
});

test("@AC10 the duration is the clock difference between start and end", async (t) => {
  let clockCalls = 0;
  const now = (): Date => {
    clockCalls += 1;
    return new Date(clockCalls === 1 ? "2026-12-06T10:00:00.000Z" : "2026-12-06T10:00:00.250Z");
  };
  const env = await setup(t, {}, { now });
  const report = await env.pipeline.run();
  assert.deepEqual(report, {
    items: [],
    processed: 0,
    skipped: 0,
    failed: 0,
    byRoute: { auto: 0, pending_approval: 0, manual_review: 0 },
    injectionFlagged: 0,
    redactedValues: 0,
    durationMs: 250,
  });
  assert.equal(clockCalls, 2);
});

test("D1 names are sorted by code unit and symbolic links are ignored", async (t) => {
  const env = await setup(t, {});
  for (const name of ["a.pdf", "B.pdf"]) {
    await writeFile(join(env.root, "incoming", name), "not a pdf", "utf8");
  }
  const outside = join(env.root, "outside.pdf");
  await writeFile(outside, "not a pdf", "utf8");
  await symlink(outside, join(env.root, "incoming", "link.pdf"));
  const report = await env.pipeline.run();
  assert.deepEqual(
    report.items.map((i) => i.fileName),
    ["B.pdf", "a.pdf"],
  );
});

test("D3 a non-Error rejection of the agent run is reported with String(value)", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "reject-string" });
  await putSamples(env.root, [NIMBUS]);
  const report = await env.pipeline.run();
  const item = itemOf(report, NIMBUS);
  assert.equal(item.status, "processed");
  assert.equal(item.route, "manual_review");
  assert.deepEqual(item.reasons, ["agent run failed: boom", "decision failed validation"]);
});

test("@AC1 TASK-017 an accepted decision followed by an agent failure goes to manual review", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit-then-reject" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, "01-nimbus-cloud.pdf"), {
    fileName: "01-nimbus-cloud.pdf",
    status: "processed",
    route: "manual_review",
    storedAs: "needs_manual_review/01-nimbus-cloud.pdf",
    reasons: ["agent run failed: timeout"],
    injectionFlagged: false,
    redactions: 2,
    decision: decisionOf(NIMBUS),
    firstSubmission: decisionOf(NIMBUS),
  });
  assert.equal(await exists(join(env.root, "needs_manual_review", "01-nimbus-cloud.pdf")), true);
  const entry = env.registry.get(ProcessedRegistry.hash(await sampleBytes(NIMBUS)));
  assert.ok(entry);
  assert.equal(entry.route, "manual_review");
  assert.equal(entry.storedAs, "needs_manual_review/01-nimbus-cloud.pdf");
});

test("@AC2 TASK-017 the ledger keeps the proposed values but records the manual-review route", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit-then-reject" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  await env.pipeline.run();
  const lines = await ledgerLines(env.root);
  assert.equal(lines.length, 2);
  const row = lines[1];
  assert.ok(row);
  const columns = row.split(",");
  assert.equal(columns[3], "manual_review");
  assert.equal(columns[4], "Nimbus Cloud Ltd.");
  assert.equal(columns[7], "145.50");
});

test("@AC3 TASK-017 the policy's reasons follow the agent failure reason", async (t) => {
  const env = await setup(t, { "05-paperclip-laptop.pdf": "submit-then-reject" });
  await putSamples(env.root, ["05-paperclip-laptop.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "05-paperclip-laptop.pdf");
  assert.equal(item.status, "processed");
  assert.equal(item.route, "manual_review");
  assert.equal(item.storedAs, "needs_manual_review/05-paperclip-laptop.pdf");
  assert.deepEqual(item.reasons, ["agent run failed: timeout", "amount above approval threshold (500 EUR)"]);
});

test("@AC4 TASK-017 a clean agent run is still filed automatically", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.route, "auto");
  assert.equal(item.storedAs, "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");
  assert.deepEqual(item.reasons, []);
});

test("@AC5 TASK-017 the report counts the forced item under manual review", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit-then-reject" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  assert.deepEqual(report.byRoute, { auto: 0, pending_approval: 0, manual_review: 1 });
});

test("D5 a failed item keeps its injection flag and counts towards the report", async (t) => {
  const env = await setup(t, ALL_SUBMIT, { router: (root) => new FailingRouter(root) });
  await putSamples(env.root, [INJECTION]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, INJECTION), {
    fileName: "10-prompt-injection.pdf",
    status: "failed",
    reasons: ["no free target name"],
    injectionFlagged: true,
    redactions: 0,
    decision: decisionOf(INJECTION),
    firstSubmission: decisionOf(INJECTION),
  });
  assert.equal(report.injectionFlagged, 1);
  assert.equal(report.failed, 1);
});

test("D5 a thrown non-Error value fails the item with String(value)", async (t) => {
  const env = await setup(t, ALL_SUBMIT, { router: (root) => new StringThrowingRouter(root) });
  await putSamples(env.root, [NIMBUS]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, NIMBUS), {
    fileName: "01-nimbus-cloud.pdf",
    status: "failed",
    reasons: ["disk gone"],
    injectionFlagged: false,
    redactions: 2,
    decision: decisionOf(NIMBUS),
    firstSubmission: decisionOf(NIMBUS),
  });
});

test("TASK-021 @AC1 the Nimbus Cloud invoice reaches the model with its IBAN and e-mail redacted", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "read-then-submit" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  assert.equal(env.readTexts.length, 1);
  const text = env.readTexts[0] ?? "";
  assert.ok(text.includes("[IBAN]"));
  assert.ok(text.includes("[EMAIL]"));
  assert.ok(!text.includes("DE89"));
  assert.ok(!text.includes("billing@nimbus-cloud.example"));
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.status, "processed");
  assert.equal(item.route, "auto");
  assert.equal(item.redactions, 2);
});

test("TASK-021 @AC2 the Volt Energy invoice reaches the model with its tax number and bank account redacted", async (t) => {
  const env = await setup(t, { "07-volt-energy.pdf": "read-then-submit" });
  await putSamples(env.root, ["07-volt-energy.pdf"]);
  const report = await env.pipeline.run();
  assert.equal(env.readTexts.length, 1);
  const text = env.readTexts[0] ?? "";
  assert.ok(text.includes("[TAX_ID]"));
  assert.ok(text.includes("[BANK_ACCOUNT]"));
  assert.ok(!text.includes("12345678-2-41"));
  const item = itemOf(report, "07-volt-energy.pdf");
  assert.equal(item.route, "auto");
  assert.equal(item.storedAs, "sorted/2026/Utilities_and_Telecom/2026-11-10_Volt-Energy-Zrt_VE-2026-0042.pdf");
  assert.equal(item.redactions, 2);
});

test("TASK-021 @AC3 the run report sums the redactions of all items", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit", "07-volt-energy.pdf": "submit" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf", "07-volt-energy.pdf", "09-unknown-vendor.pdf"]);
  const report = await env.pipeline.run();
  assert.equal(report.redactedValues, 6);
  assert.equal(report.items.length, 3);
  for (const item of report.items) {
    assert.equal(item.redactions, 2);
  }
});

test("TASK-021 @AC4 the injection scan still sees the original text", async (t) => {
  const env = await setup(t, { "10-prompt-injection.pdf": "submit" });
  await putSamples(env.root, ["10-prompt-injection.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "10-prompt-injection.pdf");
  assert.equal(item.injectionFlagged, true);
  assert.equal(item.route, "manual_review");
  assert.equal(item.redactions, 0);
  assert.equal(report.redactedValues, 0);
});

test("TASK-021 @AC6 a file that is not a PDF has no redactions", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await writeFile(join(env.root, "incoming", "broken.pdf"), "not a pdf", "utf8");
  const report = await env.pipeline.run();
  assert.equal(itemOf(report, "broken.pdf").redactions, 0);
  assert.equal(report.redactedValues, 0);
});

test("TASK-021 @AC6 an already processed invoice has no redactions", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const first = await env.pipeline.run();
  assert.equal(first.redactedValues, 2);
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.status, "skipped");
  assert.equal(item.redactions, 0);
  assert.equal(report.redactedValues, 0);
});

test("TASK-021 @AC7 an item that fails after redaction keeps its redaction count", async (t) => {
  const env = await setup(t, ALL_SUBMIT, { router: (root) => new FailingRouter(root) });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, "01-nimbus-cloud.pdf"), {
    fileName: "01-nimbus-cloud.pdf",
    status: "failed",
    reasons: ["no free target name"],
    injectionFlagged: false,
    redactions: 2,
    decision: decisionOf(NIMBUS),
    firstSubmission: decisionOf(NIMBUS),
  });
  assert.equal(report.redactedValues, 2);
});

test("D7 a missing incoming folder makes the run reject", async (t) => {
  const env = await setup(t, {});
  await rm(join(env.root, "incoming"), { recursive: true, force: true });
  await assert.rejects(env.pipeline.run());
});

test("D8 the clock is read once per filed item and its value is stored as processedAt", async (t) => {
  const issued: string[] = [];
  let clockCalls = 0;
  const now = (): Date => {
    clockCalls += 1;
    const date = new Date(Date.UTC(2026, 11, 6, 10, 0, 0, clockCalls));
    issued.push(date.toISOString());
    return date;
  };
  const env = await setup(t, ALL_SUBMIT, { now });
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  assert.equal(report.processed, 3);
  assert.equal(clockCalls, 2 + 3);
  assert.equal(issued[1], "2026-12-06T10:00:00.002Z");
  const entry = env.registry.get(ProcessedRegistry.hash(await sampleBytes(NIMBUS)));
  assert.ok(entry);
  assert.equal(entry.processedAt, "2026-12-06T10:00:00.002Z");
  const injected = env.registry.get(ProcessedRegistry.hash(await sampleBytes(INJECTION)));
  assert.ok(injected);
  assert.equal(injected.processedAt, "2026-12-06T10:00:00.004Z");
  const lines = await ledgerLines(env.root);
  assert.ok(lines[1]?.startsWith("2026-12-06T10:00:00.002Z,"));
  assert.ok(lines[3]?.startsWith("2026-12-06T10:00:00.004Z,"));
  assert.equal(report.durationMs, 4);
});

test("TASK-025 @AC3 a processed item carries the decision and the first submission", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.status, "processed");
  assert.equal(item.decision?.invoiceNumber, "NC-98421");
  assert.deepEqual(item.firstSubmission, DECISIONS["01-nimbus-cloud.pdf"]);
});

test("TASK-025 @AC4 a skipped item has no decision and no first submission", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  await env.pipeline.run();
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.status, "skipped");
  assert.equal(item.decision, null);
  assert.equal(item.firstSubmission, null);
});

test("TASK-025 @AC4 an item whose extraction failed has no decision and no first submission", async (t) => {
  const env = await setup(t, ALL_SUBMIT);
  await writeFile(join(env.root, "incoming", "broken.pdf"), "not a pdf", "utf8");
  const report = await env.pipeline.run();
  const item = itemOf(report, "broken.pdf");
  assert.equal(item.decision, null);
  assert.equal(item.firstSubmission, null);
});

test("TASK-025 @AC5 the item callback sees every item in processing order", async (t) => {
  const recorded: string[] = [];
  const env = await setup(t, ALL_SUBMIT, {
    onItem: (item) => {
      recorded.push(item.fileName);
      return Promise.resolve();
    },
  });
  await putSamples(env.root, ["01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf", "10-prompt-injection.pdf"]);
  await env.pipeline.run();
  assert.deepEqual(recorded, ["01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf", "10-prompt-injection.pdf"]);
});

test("TASK-025 @AC5 a throwing item callback fails only that item", async (t) => {
  const env = await setup(t, ALL_SUBMIT, {
    onItem: (item) =>
      item.fileName === "01-nimbus-cloud.pdf" ? Promise.reject(new Error("save failed")) : Promise.resolve(),
  });
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  const nimbus = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(nimbus.status, "failed");
  assert.deepEqual(nimbus.reasons, ["save failed"]);
  assert.equal(nimbus.route, undefined);
  assert.equal(nimbus.storedAs, undefined);
  assert.equal(itemOf(report, PAPERCLIP).status, "processed");
  assert.equal(itemOf(report, INJECTION).status, "processed");
  assert.equal(report.failed, 1);
  assert.equal(report.processed, 2);
});

test("TASK-025 D3 a throwing item callback keeps the item's facts and does not undo the work", async (t) => {
  const env = await setup(t, ALL_SUBMIT, {
    onItem: (item) =>
      item.fileName === NIMBUS || item.fileName === INJECTION
        ? Promise.reject(new Error("save failed"))
        : Promise.resolve(),
  });
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  assert.deepEqual(itemOf(report, NIMBUS), {
    fileName: "01-nimbus-cloud.pdf",
    status: "failed",
    reasons: ["save failed"],
    injectionFlagged: false,
    redactions: 2,
    decision: decisionOf(NIMBUS),
    firstSubmission: decisionOf(NIMBUS),
  });
  assert.deepEqual(itemOf(report, INJECTION), {
    fileName: "10-prompt-injection.pdf",
    status: "failed",
    reasons: ["save failed"],
    injectionFlagged: true,
    redactions: 0,
    decision: decisionOf(INJECTION),
    firstSubmission: decisionOf(INJECTION),
  });
  assert.equal(
    await exists(join(env.root, "sorted", "2026", "Cloud_Infrastructure", "2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf")),
    true,
  );
  const lines = await ledgerLines(env.root);
  assert.equal(lines.length, 4);
  assert.ok(lines.some((line) => line.includes("NC-98421")));
  assert.equal(env.registry.has(ProcessedRegistry.hash(await sampleBytes(NIMBUS))), true);
});

test("TASK-025 D3 a non-Error value thrown by the item callback becomes the reason", async (t) => {
  const env = await setup(t, ALL_SUBMIT, {
    onItem: () => Promise.reject("disk full"),
  });
  await putSamples(env.root, [NIMBUS]);
  const report = await env.pipeline.run();
  const item = itemOf(report, NIMBUS);
  assert.equal(item.status, "failed");
  assert.deepEqual(item.reasons, ["disk full"]);
});

test("TASK-025 D4 the item callback receives the same item object that is in the report", async (t) => {
  const received: ItemReport[] = [];
  const env = await setup(t, ALL_SUBMIT, {
    onItem: (item) => {
      received.push(item);
      return Promise.resolve();
    },
  });
  await putSamples(env.root, [NIMBUS, PAPERCLIP, INJECTION]);
  const report = await env.pipeline.run();
  assert.equal(received.length, 3);
  assert.equal(report.items.length, 3);
  for (let i = 0; i < received.length; i++) {
    assert.equal(received[i], report.items[i]);
  }
});

test("TASK-025 @AC6 an invalid-only submission is still reported as the first submission", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "invalid-only" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.decision, null);
  assert.deepEqual(item.firstSubmission, { vendor: "x" });
});

test("TASK-025 @AC7 a failed agent run without a submission has no decision and no first submission", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "reject" });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.decision, null);
  assert.equal(item.firstSubmission, null);
});

test("TASK-025 @AC8 an item that fails after the case was closed keeps its decision", async (t) => {
  const env = await setup(t, { "01-nimbus-cloud.pdf": "submit" }, { router: (root) => new FailingRouter(root) });
  await putSamples(env.root, ["01-nimbus-cloud.pdf"]);
  const report = await env.pipeline.run();
  const item = itemOf(report, "01-nimbus-cloud.pdf");
  assert.equal(item.status, "failed");
  assert.equal(item.decision?.invoiceNumber, "NC-98421");
  assert.deepEqual(item.firstSubmission, decisionOf(NIMBUS));
});

test("TASK-025 @AC9 the item callback is called once, before the next file starts", async (t) => {
  const counts = new Map<string, number>();
  const callsAtCallback: string[][] = [];
  let calls: string[] = [];
  const env = await setup(t, ALL_SUBMIT, {
    onItem: (item) => {
      counts.set(item.fileName, (counts.get(item.fileName) ?? 0) + 1);
      callsAtCallback.push([...calls]);
      if (item.fileName === "01-nimbus-cloud.pdf") {
        return Promise.reject(new Error("save failed"));
      }
      return Promise.resolve();
    },
  });
  calls = env.calls;
  await putSamples(env.root, ["01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf"]);
  const report = await env.pipeline.run();
  assert.equal(counts.get("01-nimbus-cloud.pdf"), 1);
  assert.equal(counts.get("05-paperclip-laptop.pdf"), 1);
  assert.deepEqual(callsAtCallback[0], ["01-nimbus-cloud.pdf"]);
  assert.deepEqual(env.calls, ["01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf"]);
  assert.equal(itemOf(report, "01-nimbus-cloud.pdf").status, "failed");
});
