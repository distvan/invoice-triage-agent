import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { guard, Harness } from "@openworkerai/harness-sdk";
import { AuditLedger } from "./audit-ledger.ts";
import { CategoryPolicy } from "./category-policy.ts";
import { DecisionValidator } from "./decision-validator.ts";
import { EvalRunner } from "./eval-runner.ts";
import { FileRouter } from "./file-router.ts";
import { InjectionScanner } from "./injection-scanner.ts";
import { InvoiceTextExtractor } from "./invoice-text-extractor.ts";
import { type HarnessLike, OpenWorkerDecisionProvider } from "./openworker-decision-provider.ts";
import { ProcessedRegistry } from "./processed-registry.ts";
import { ReviewPolicy } from "./review-policy.ts";
import { RoutingPathBuilder } from "./routing-path-builder.ts";
import { RunSummary } from "./run-summary.ts";
import { SampleInvoiceFactory } from "./sample-invoice-factory.ts";
import { SourceCrossCheck } from "./source-cross-check.ts";
import { TriagePipeline } from "./triage-pipeline.ts";
import { TriageToolset } from "./triage-toolset.ts";
import { VendorRegistry } from "./vendor-registry.ts";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const samples = args.includes("--samples");
  const evalIndex = args.indexOf("--eval");
  const evalPath = evalIndex >= 0 ? args[evalIndex + 1] : undefined;
  const rootArg = args.find((a, i) => !a.startsWith("--") && !(evalIndex >= 0 && i === evalIndex + 1));
  const rootDir = resolve(rootArg ?? "./workspace");

  if (samples) {
    const incoming = join(rootDir, "incoming");
    await mkdir(incoming, { recursive: true });
    const names = await new SampleInvoiceFactory().writeAll(incoming);
    for (const name of names) {
      process.stdout.write(`${name}\n`);
    }
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const modelId = process.env.ANTHROPIC_MODEL;
  if (apiKey === undefined || apiKey === "" || modelId === undefined || modelId === "") {
    process.stderr.write("Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL (see .env.example)\n");
    process.exitCode = 2;
    return;
  }

  const expected = evalPath === undefined ? undefined : EvalRunner.parse(await readFile(evalPath, "utf8"));

  const harness = await Harness.start({
    stateDir: join(rootDir, ".openworker-state"),
    sandbox: "off",
    guardrails: { modelOutput: [guard.secrets({ action: "redact" })] },
  });
  try {
    await harness.setModelProvider({
      name: "Anthropic",
      api: "anthropic",
      credentials: { apiKeyEnv: "ANTHROPIC_API_KEY", storage: "memory" },
    });

    const categories = new CategoryPolicy();
    const vendors = VendorRegistry.defaults();
    const today = new Date().toISOString().slice(0, 10);
    const validator = new DecisionValidator(categories, vendors, today);
    const toolset = new TriageToolset(validator, new SourceCrossCheck(), categories);
    const provider = new OpenWorkerDecisionProvider(harness as unknown as HarnessLike, toolset, modelId);
    await provider.start();
    const registry = await ProcessedRegistry.open(join(rootDir, "state", "processed.json"));
    const ledger = new AuditLedger(join(rootDir, "audit"));

    const report = await new TriagePipeline({
      rootDir,
      extractor: new InvoiceTextExtractor(),
      scanner: new InjectionScanner(),
      toolset,
      provider,
      vendors,
      policy: new ReviewPolicy(),
      paths: new RoutingPathBuilder(categories),
      router: new FileRouter(rootDir),
      registry,
      ledger,
      now: () => new Date(),
    }).run();

    for (const i of report.items) {
      process.stdout.write(`${i.fileName} -> ${i.route ?? i.status} ${i.storedAs ?? "-"} [${i.reasons.join("; ")}]\n`);
    }
    process.stdout.write(`${new RunSummary().format(report)}\n`);
    if (expected !== undefined) {
      const runner = new EvalRunner();
      const result = runner.evaluate(report, expected);
      process.stdout.write(`${runner.format(result)}\n`);
      if (result.failed > 0) {
        process.exitCode = 1;
      }
    }
  } finally {
    await harness.shutdown();
  }
}

await main();
