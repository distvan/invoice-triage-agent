# Plan for TASK-016

## Files
| File | Action |
|------|--------|
| `src/openworker-decision-provider.ts` | create: class `OpenWorkerDecisionProvider` + exported types |
| `src/cli.ts` | create: script, no export |
| `.env.example` | create (project root) |
| `tests/openworker-decision-provider.test.ts` | create |

No other file changes. Do not touch `package.json`, `tsconfig.json`, `biome.json`, `.gitignore` (already ignores
`.env` and keeps `.env.example`).

## `src/openworker-decision-provider.ts`
Does **not** import `@openworkerai/harness-sdk`.

```ts
import type { DecisionProvider } from "./triage-pipeline.ts";
import type { ToolContext, ToolDefinition, TriageToolset } from "./triage-toolset.ts";

export type SessionLike = ...;   // exactly as in the task
export type AgentLike = ...;
export type HarnessLike = ...;
export type AgentDefinition = ...;

const INSTRUCTIONS = "You file supplier invoices. ..."; // copy verbatim from task.md, character for character
const PROMPT = "Process the invoice in this session.";

/** ... */
export class OpenWorkerDecisionProvider implements DecisionProvider {
  readonly #harness: HarnessLike;
  readonly #toolset: TriageToolset;
  readonly #modelId: string;
  readonly #cases = new Map<string, string>(); // harness session id -> case id
  #agent: AgentLike | undefined;

  static agentDefinition(modelId: string): AgentDefinition;
  constructor(harness: HarnessLike, toolset: TriageToolset, modelId: string); // assign fields, no parameter properties
  async start(): Promise<void>;
  async decide(caseId: string): Promise<void>;
}
```

- `agentDefinition`: returns a fresh object literal each call:
  `{ name: "invoice-triage-v1", instructions: INSTRUCTIONS, defaultModel: { provider: "Anthropic", name: modelId },
  tools: ["invoices.read_invoice", "invoices.submit_decision"], planning: false, memory: false, scheduling: false,
  builtinTools: { askUser: false, readHistory: false }, approvals: { mode: "never" },
  limits: { maxModelCalls: 8, maxOutputTokens: 8000, maxOutputTokensPerCall: 1024, summaryTokens: 256 } }`.
- `start`: build `wrapped: Record<string, ToolDefinition>` by iterating `Object.entries(toolset.definitions())`; each
  entry `{ description: d.description, inputSchema: d.inputSchema, execute: (args, context: ToolContext) =>
  d.execute(args, { sessionId: this.#cases.get(context.sessionId) ?? "unknown" }) }` (decisions D1). Then
  `await harness.registerTools({ namespace: toolset.namespace(), tools: wrapped })`, then
  `const agent = harness.createAgent(OpenWorkerDecisionProvider.agentDefinition(this.#modelId)); await agent.ready();
  this.#agent = agent;` (set `#agent` only after `ready()` resolves).
- `decide`: `if (this.#agent === undefined) throw new Error("provider not started")` (async method → rejection).
  `const session = await agent.newSession(); this.#cases.set(session.id, caseId);`
  `try { result = await session.run(PROMPT) } finally { this.#cases.delete(session.id) }`.
  If `result.status !== "completed"`: `throw new Error(\`agent run ended: ${status}${failure !== undefined ? \` (${failure})\` : ""}\`)`.
  Errors of `newSession`/`run` are not caught (D2).
- `/** */` on the class and on `agentDefinition`, constructor, `start`, `decide`.

## `src/cli.ts`
Script with an `async function main(): Promise<void>` called at top level (`await main();`). Imports:
`node:fs/promises` (`mkdir`), `node:path` (`join`), `{ Harness, guard } from "@openworkerai/harness-sdk"`, and every
component by a relative path in `src/` with the `.ts` extension (`./category-policy.ts`, ...).

1. Args (D4): `const args = process.argv.slice(2)`; `samples = args.includes("--samples")`;
   `rootDir = args.find((a) => !a.startsWith("--")) ?? "./workspace"`.
2. `--samples`: `const incoming = join(rootDir, "incoming"); await mkdir(incoming, { recursive: true });`
   `const names = await new SampleInvoiceFactory().writeAll(incoming);` print each name; return.
3. Env (D3): `const apiKey = process.env.ANTHROPIC_API_KEY; const modelId = process.env.ANTHROPIC_MODEL;` if either is
   `undefined` or `""`: `console.error("Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL (see .env.example)"); process.exitCode = 2; return;`
   Never print the key (only test it for presence).
4. `const harness = await Harness.start({ stateDir: join(rootDir, ".openworker-state"), sandbox: "off", guardrails: { modelOutput: [guard.secrets({ action: "redact" })] } });`
   then `try { ... } finally { await harness.shutdown(); }` (D7) around everything below, including
   `harness.setModelProvider({ name: "Anthropic", api: "anthropic", credentials: { apiKeyEnv: "ANTHROPIC_API_KEY", storage: "memory" } })`
   (await it if the SDK returns a promise).
5. Components: `categories = new CategoryPolicy()`, `vendors = VendorRegistry.defaults()`,
   `today = new Date().toISOString().slice(0, 10)` (D5), `validator = new DecisionValidator(categories, vendors, today)`,
   `toolset = new TriageToolset(validator, new SourceCrossCheck(), categories)`,
   `provider = new OpenWorkerDecisionProvider(harness as unknown as HarnessLike, toolset, modelId)` (the only type
   assertion), `await provider.start()`, `registry = await ProcessedRegistry.open(join(rootDir, "state", "processed.json"))`,
   `ledger = new AuditLedger(join(rootDir, "audit"))`, then `new TriagePipeline({ rootDir, extractor: new InvoiceTextExtractor(),
   scanner: new InjectionScanner(), toolset, provider, vendors, policy: new ReviewPolicy(), paths: new RoutingPathBuilder(categories),
   router: new FileRouter(rootDir), registry, ledger, now: () => new Date() }).run()`.
6. Output: per item `console.log(\`${i.fileName} -> ${i.route ?? i.status} ${i.storedAs ?? "-"} [${i.reasons.join("; ")}]\`)` (D6),
   then `console.log(new RunSummary().format(report))`.

SDK typing: the exact exported names/option types come from the installed `@openworkerai/harness-sdk` d.ts; the task
states `Harness.start`, `guard.secrets`, `setModelProvider`, `shutdown`. If tsc reports a mismatch in an option shape,
adapt only `cli.ts` to the SDK's real types; never use `any` or `!`. No other npm import.

## `.env.example`
```
# Copy to .env and fill in. .env is never committed.
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=
```

## Testing approach (`tests/openworker-decision-provider.test.ts`)
Setup like `tests/triage-toolset.test.ts`: `CategoryPolicy`, `DecisionValidator(categories, VendorRegistry.defaults(), "2026-12-06")`,
`SourceCrossCheck`, `TriageToolset`; text `"Nimbus Cloud Ltd.\nInvoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"`
and the VALID decision from that test file (copy the constants, do not import from a test).

Fake harness (typed as `HarnessLike`): records `registerTools` definitions and `createAgent` definitions in arrays;
`createAgent` returns an `AgentLike` whose `ready()` resolves and `newSession()` returns the next fake from a queue.
Fake `SessionLike`: `{ id, run: async () => { await behaviour(); return result; } }` where `behaviour` calls the
registered (wrapped) tool from the recorded `registerTools` call, e.g.
`registered.tools.submit_decision.execute(VALID, { sessionId: "sess-1" })` (narrow `undefined` with `assert.ok`).

| Scenario | Test |
|---|---|
| @AC1 | `agentDefinition("claude-test")`: `deepEqual` the whole object, incl. exact instructions, limits 8/8000/1024/256 |
| @AC2 | after `start()`: one `registerTools` call, namespace `"invoices"`, `Object.keys(tools).sort()` = `["read_invoice","submit_decision"]`, descriptions/inputSchemas equal the toolset's (D1); one `createAgent` call `deepEqual` to `agentDefinition(model)`; `ready()` was awaited |
| @AC3 | `toolset.open("01-nimbus-cloud.pdf", ...)`; session `"sess-1"` submits VALID via wrapped tool and records the `{ accepted: true }` result; `decide` resolves; `toolset.close("01-nimbus-cloud.pdf").decision` deepEquals VALID |
| @AC4 | after AC3-style decide, wrapped `read_invoice` with `{ sessionId: "sess-1" }` returns `{ error: "unknown session" }`; wrapped `submit_decision` with an unmapped id returns `{ accepted: false, errors: ["unknown session"] }` |
| @AC5 | two tests (or a loop): `{ status: "failed", failure: "rate limited" }` → `assert.rejects(..., { message: "agent run ended: failed (rate limited)" })`; `{ status: "cancelled" }` → `"agent run ended: cancelled"` |
| @AC6 | new provider, no `start()`: `assert.rejects(decide("01-nimbus-cloud.pdf"), { message: "provider not started" })`; fake harness got no calls |
| @AC7 | `readFile(new URL("../.env.example", import.meta.url), "utf8")`; lines (trim `\r`) include exactly `"ANTHROPIC_API_KEY="` and `"ANTHROPIC_MODEL="`; no line starts with `ANTHROPIC_API_KEY=` and has more characters |
| @AC8 | session `"sess-1"` returns `{ status: "failed" }`; after the rejection, wrapped `read_invoice` in `"sess-1"` returns `{ error: "unknown session" }` even with a case open for `"01-nimbus-cloud.pdf"` |
| @AC9 | session `run` throws `new Error("network down")`: `decide` rejects with message `"network down"`; afterwards `"sess-1"` is unmapped |

Every quoted value in `acceptance.feature` must appear literally in the test file (incl. `"invoices.read_invoice"`,
`"invoices.submit_decision"`, `"Anthropic"`, `"never"`, `"failed"`, `"cancelled"`). Test names start with the `@ACn` tag.
`cli.ts` is not run by tests; tsc and Biome check it.
