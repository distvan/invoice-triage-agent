import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { guard, Harness } from "@openworkerai/harness-sdk";
import { AuditLedger } from "./audit-ledger.ts";
import { CategoryPolicy } from "./category-policy.ts";
import { DecisionValidator } from "./decision-validator.ts";
import { EvalRunner } from "./eval-runner.ts";
import { FileRouter } from "./file-router.ts";
import { InjectionScanner } from "./injection-scanner.ts";
import { InvoiceDatasetGenerator } from "./invoice-dataset-generator.ts";
import { InvoiceTextExtractor } from "./invoice-text-extractor.ts";
import { ItemLog } from "./item-log.ts";
import { type HarnessLike, OpenWorkerDecisionProvider } from "./openworker-decision-provider.ts";
import { ProcessedRegistry } from "./processed-registry.ts";
import { ReviewPolicy } from "./review-policy.ts";
import { RoutingPathBuilder } from "./routing-path-builder.ts";
import { RunSummary } from "./run-summary.ts";
import { SampleInvoiceFactory } from "./sample-invoice-factory.ts";
import { type DatasetEntry, ScaleEvaluator } from "./scale-evaluator.ts";
import { SensitiveDataRedactor } from "./sensitive-data-redactor.ts";
import { SourceCrossCheck } from "./source-cross-check.ts";
import { TemplatePack } from "./template-pack.ts";
import { type ItemReport, TriagePipeline } from "./triage-pipeline.ts";
import { TriageToolset } from "./triage-toolset.ts";
import { VendorRegistry } from "./vendor-registry.ts";

function parseDataset(json: string): DatasetEntry[] {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value)) {
    throw new Error("invalid dataset: not a JSON array");
  }
  return value as DatasetEntry[];
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const samples = args.includes("--samples");
  const valueFlags = ["--eval", "--dataset", "--seed", "--scale-eval"];
  const valuePositions = new Set<number>();
  for (const flag of valueFlags) {
    const idx = args.indexOf(flag);
    if (idx >= 0) {
      valuePositions.add(idx + 1);
    }
  }
  const flagValue = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    if (idx < 0) {
      return undefined;
    }
    const value = args[idx + 1];
    return value === undefined || value.startsWith("--") ? undefined : value;
  };
  const noPack = args.includes("--no-pack");
  const evalPath = flagValue("--eval");
  const rootArg = args.find((a, i) => !a.startsWith("--") && !valuePositions.has(i));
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

  if (args.includes("--dataset") || args.includes("--seed")) {
    const countText = flagValue("--dataset");
    const seedText = flagValue("--seed");
    if (countText === undefined || seedText === undefined || !/^\d+$/.test(countText) || !/^\d+$/.test(seedText)) {
      process.stderr.write("Use --dataset <count> --seed <number>\n");
      process.exitCode = 2;
      return;
    }
    const count = Number(countText);
    const seed = Number(seedText);
    const pack = noPack
      ? undefined
      : TemplatePack.parse(await readFile(new URL("../data/template-pack.json", import.meta.url), "utf8"));
    const invoices = new InvoiceDatasetGenerator(seed, pack).generate(count);
    const entries: DatasetEntry[] = invoices.map((g) => ({
      fileName: g.fileName,
      kind: g.kind,
      group: g.group,
      truth: g.truth,
      expected: g.expected,
    }));
    await mkdir(rootDir, { recursive: true });
    await writeFile(join(rootDir, "dataset.json"), `${JSON.stringify(entries, null, 2)}\n`, { flag: "wx" });
    const incoming = join(rootDir, "incoming");
    await mkdir(incoming, { recursive: true });
    const factory = new SampleInvoiceFactory();
    for (const g of invoices) {
      await writeFile(join(incoming, g.fileName), await factory.render({ fileName: g.fileName, lines: g.lines }), {
        flag: "wx",
      });
    }
    process.stdout.write(`Generated ${count} invoices (seed ${seed}, pack: ${pack === undefined ? "no" : "yes"})\n`);
    return;
  }

  const scaleRequested = args.includes("--scale-eval");
  const scalePath = flagValue("--scale-eval");
  if (scaleRequested && scalePath === undefined) {
    process.stderr.write("Use --scale-eval <path to dataset.json>\n");
    process.exitCode = 2;
    return;
  }

  const providerEnv = process.env.MODEL_PROVIDER ?? "";
  let providerName: "Anthropic" | "Ollama";
  let modelId: string;
  if (providerEnv === "" || providerEnv === "anthropic") {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    const anthropicModel = process.env.ANTHROPIC_MODEL;
    if (apiKey === undefined || apiKey === "" || anthropicModel === undefined || anthropicModel === "") {
      process.stderr.write("Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL (see .env.example)\n");
      process.exitCode = 2;
      return;
    }
    providerName = "Anthropic";
    modelId = anthropicModel;
  } else if (providerEnv === "ollama") {
    const ollamaModel = process.env.OLLAMA_MODEL;
    if (ollamaModel === undefined || ollamaModel === "") {
      process.stderr.write("Set OLLAMA_MODEL (see .env.example)\n");
      process.exitCode = 2;
      return;
    }
    providerName = "Ollama";
    modelId = ollamaModel;
  } else {
    process.stderr.write("MODEL_PROVIDER must be anthropic or ollama\n");
    process.exitCode = 2;
    return;
  }

  const expected = evalPath === undefined ? undefined : EvalRunner.parse(await readFile(evalPath, "utf8"));
  const dataset = scalePath === undefined ? undefined : parseDataset(await readFile(scalePath, "utf8"));

  process.stdout.write(`Model: ${providerName} / ${modelId}\n`);

  const harness = await Harness.start({
    stateDir: join(rootDir, ".openworker-state"),
    sandbox: "off",
    guardrails: { modelOutput: [guard.secrets({ action: "redact" })] },
  });
  try {
    if (providerName === "Anthropic") {
      await harness.setModelProvider({
        name: "Anthropic",
        api: "anthropic",
        credentials: { apiKeyEnv: "ANTHROPIC_API_KEY", storage: "memory" },
      });
    } else {
      const baseUrl = process.env.OLLAMA_BASE_URL;
      await harness.setModelProvider({
        name: "Ollama",
        api: "chat-completions",
        baseUrl: baseUrl === undefined || baseUrl === "" ? "http://127.0.0.1:11434/v1" : baseUrl,
        streamUsage: false,
        inferenceOptions: { timeouts: OpenWorkerDecisionProvider.localModelTimeouts() },
      });
    }

    const categories = new CategoryPolicy();
    const vendors = VendorRegistry.defaults();
    const today = new Date().toISOString().slice(0, 10);
    const validator = new DecisionValidator(categories, vendors, today);
    const toolset = new TriageToolset(validator, new SourceCrossCheck(), categories);
    const provider = new OpenWorkerDecisionProvider(harness as unknown as HarnessLike, toolset, modelId, providerName);
    await provider.start();
    const registry = await ProcessedRegistry.open(join(rootDir, "state", "processed.json"));
    const ledger = new AuditLedger(join(rootDir, "audit"));

    const evalDir = join(rootDir, "eval");
    const logPath = join(evalDir, "items.jsonl");
    if (dataset !== undefined) {
      await mkdir(evalDir, { recursive: true });
      await appendFile(logPath, "");
    }
    const onItem = async (item: ItemReport): Promise<void> => {
      await appendFile(logPath, `${JSON.stringify(item)}\n`);
    };

    const report = await new TriagePipeline({
      ...(dataset === undefined ? {} : { onItem }),
      rootDir,
      extractor: new InvoiceTextExtractor(),
      scanner: new InjectionScanner(),
      redactor: new SensitiveDataRedactor(),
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
    process.stdout.write(`Sensitive values redacted before the model: ${report.redactedValues}\n`);
    if (expected !== undefined) {
      const runner = new EvalRunner();
      const result = runner.evaluate(report, expected);
      process.stdout.write(`${runner.format(result)}\n`);
      if (result.failed > 0) {
        process.exitCode = 1;
      }
    }
    if (dataset !== undefined) {
      const items = ItemLog.parse(await readFile(logPath, "utf8"));
      const evaluator = new ScaleEvaluator();
      const scale = evaluator.evaluate(items, dataset);
      const text = evaluator.format(scale);
      await writeFile(join(evalDir, "report.md"), `${text}\n`);
      await writeFile(join(evalDir, "report.json"), `${JSON.stringify(scale, null, 2)}\n`);
      process.stdout.write(`${text}\n`);
    }
  } finally {
    await harness.shutdown();
  }
}

await main();
