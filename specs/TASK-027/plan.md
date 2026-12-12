# Plan for TASK-027

## Files
| File | Action |
|---|---|
| `src/item-log.ts` | create: `export class ItemLog` |
| `tests/item-log.test.ts` | create: `node:test` tests for @AC1–@AC5 |
| `src/cli.ts` | modify: `--dataset`, `--seed`, `--no-pack`, `--scale-eval` |

No other file changes. Do not modify `package.json`, `tsconfig.json`, `biome.json` or `data/`. No new packages:
only `node:fs/promises`, `node:path` and the existing `src/` modules are used.

## `src/item-log.ts`
```ts
import type { ItemReport } from "./triage-pipeline.ts";

/** Reads the append-only item log (items.jsonl) of a scale run: one item per file name, ... */
export class ItemLog {
  /** Parses JSON-lines content; later lines replace earlier ones per file name, except "skipped" lines; ... */
  static parse(content: string): ItemReport[]
}
```
Algorithm:
- `content.split("\n")`. For line index `i` (line number `i + 1`), strip one trailing `\r`. Skip the line if
  `line.trim() === ""`.
- `let value: unknown;` then `try { value = JSON.parse(line) } catch { throw new Error(`invalid item log: line ${i + 1} is not JSON`) }`.
- `const item = value as ItemReport;` No shape validation (out of scope). No `any`, no `!`.
- Use a `Map<string, ItemReport>` keyed by `item.fileName`:
  - no entry yet → `set`;
  - entry exists and `item.status === "skipped"` → keep the existing entry;
  - otherwise → `set`. A Map keeps the first insertion position, which gives decisions.md D1.
- Return `[...map.values()]`.

## `src/cli.ts` changes
Argument parsing, at the top of `main()`:
- `valueFlags = ["--eval", "--dataset", "--seed", "--scale-eval"]`. Collect the index after each flag that is present
  in a `Set<number>` of value positions. `rootArg` = the first arg that does not start with `--` and is not at a
  value position. This keeps the current `--eval` behaviour.
- `const flagValue = (flag: string): string | undefined` returns `args[idx + 1]` when the flag is present, else
  `undefined`. A value that starts with `--` counts as missing.
- `noPack = args.includes("--no-pack")`.

`--dataset` branch: placed right after the `--samples` branch and before the provider env checks (decisions.md D4):
```ts
if (args.includes("--dataset") || args.includes("--seed")) {
  const countText = flagValue("--dataset"); const seedText = flagValue("--seed");
  if (countText === undefined || seedText === undefined || !/^\d+$/.test(countText) || !/^\d+$/.test(seedText)) {
    process.stderr.write("Use --dataset <count> --seed <number>\n"); process.exitCode = 2; return;
  }
  const count = Number(countText); const seed = Number(seedText);
  const pack = noPack ? undefined
    : TemplatePack.parse(await readFile(new URL("../data/template-pack.json", import.meta.url), "utf8"));
  const invoices = new InvoiceDatasetGenerator(seed, pack).generate(count);
  const entries: DatasetEntry[] = invoices.map((g) => ({ fileName: g.fileName, kind: g.kind, group: g.group, truth: g.truth, expected: g.expected }));
  await mkdir(rootDir, { recursive: true });
  await writeFile(join(rootDir, "dataset.json"), `${JSON.stringify(entries, null, 2)}\n`, { flag: "wx" });
  const incoming = join(rootDir, "incoming"); await mkdir(incoming, { recursive: true });
  const factory = new SampleInvoiceFactory();
  for (const g of invoices) await writeFile(join(incoming, g.fileName), await factory.render(g), { flag: "wx" });
  process.stdout.write(`Generated ${count} invoices (seed ${seed}, pack: ${pack === undefined ? "no" : "yes"})\n`);
  return;
}
```
- `new URL("../data/template-pack.json", import.meta.url)` resolves relative to `src/cli.ts`, so it is the project
  folder's `data/` folder. `readFile` accepts a URL.
- `GeneratedInvoice` matches the `SampleInvoice` shape (`fileName`, `lines`), so `render(g)` type-checks.
  Pass `{ fileName: g.fileName, lines: g.lines }` if tsc complains.
- Errors (an existing file, a bad pack) are not caught (decisions.md D6).

`--scale-eval` branch, in the model path:
- Next to the existing `expected = ... EvalRunner.parse(...)` line, which runs before `Harness.start`:
  ```ts
  const scalePath = flagValue("--scale-eval");
  const dataset = scalePath === undefined ? undefined : parseDataset(await readFile(scalePath, "utf8"));
  ```
  `function parseDataset(json: string): DatasetEntry[]` is a module-level, non-exported function in `cli.ts`. It does
  `const value: unknown = JSON.parse(json)` and throws `new Error("invalid dataset: not a JSON array")` when
  `!Array.isArray(value)`. Otherwise it returns `value as DatasetEntry[]` (decisions.md D8).
  If `--scale-eval` is given without a value: print `Use --scale-eval <path to dataset.json>` to stderr and set exit
  code 2. This is a guard, not tested.
- Before `new TriagePipeline(...)`, when `dataset !== undefined`: `const evalDir = join(rootDir, "eval")`,
  `await mkdir(evalDir, { recursive: true })`, `const logPath = join(evalDir, "items.jsonl")`, and
  `await appendFile(logPath, "")` to create the file, so that a run without items can still be read (D9).
- Pass `onItem` in the deps only when `dataset !== undefined`:
  `onItem: async (item) => { await appendFile(logPath, `${JSON.stringify(item)}\n`); }`.
  Use a conditional spread (`...(logPath === undefined ? {} : { onItem })`). `onItem: undefined` would also type-check,
  but the spread is clearer. `verbatimModuleSyntax` is on, so type-only imports must use `import type` / `type`.
- After the existing output (per-item lines, summary, redaction count, optional `--eval` block), when
  `dataset !== undefined`:
  ```ts
  const items = ItemLog.parse(await readFile(logPath, "utf8"));
  const evaluator = new ScaleEvaluator();
  const scale = evaluator.evaluate(items, dataset);
  const text = evaluator.format(scale);
  await writeFile(join(evalDir, "report.md"), `${text}\n`);
  await writeFile(join(evalDir, "report.json"), `${JSON.stringify(scale, null, 2)}\n`);
  process.stdout.write(`${text}\n`);
  ```
  No change to `process.exitCode` (decisions.md D10).
- New imports: `appendFile` and `writeFile` from `node:fs/promises`, `InvoiceDatasetGenerator`, `ItemLog`,
  `ScaleEvaluator`, `type DatasetEntry` (from `./scale-evaluator.ts`) and `TemplatePack`.
- Keep the code that `evalDir`/`logPath` depend on in scope: declare them before the pipeline call in the `try`
  block, typed `string | undefined` or computed unconditionally from `rootDir`.

## Testing approach
`tests/item-log.test.ts` imports `ItemLog` from `../src/item-log.ts` and uses `node:test` with
`node:assert/strict`. A helper builds a full `ItemReport` line, e.g.
`line(fileName, status, route?)` → `JSON.stringify({ fileName, status, route, reasons: [], injectionFlagged: false, redactions: 0, decision: null, firstSubmission: null })`.
Omit `route` when it is undefined.

| Scenario | Test |
|---|---|
| @AC1 | three lines a.pdf/auto, b.pdf/auto, a.pdf/manual_review → length 2, `[0].fileName === "a.pdf"`, `[0].route === "manual_review"`, `[1].fileName === "b.pdf"` |
| @AC2 | a.pdf processed/auto, then a.pdf skipped → length 1, status `"processed"`, route `"auto"` |
| @AC3 | a.pdf line, `""`, `"   "`, b.pdf line (and a trailing `\n`) → 2 items; also `parse("")` → `[]` |
| @AC4 | two valid lines, then `"not json"` → `assert.throws(..., /line 3/)`. Second case: `\r\n` line endings with an empty line 2 and an invalid line 3 still report `line 3` (D2) |
| @AC5 | a.pdf skipped, then a.pdf processed/pending_approval → 1 item, status `"processed"`, route `"pending_approval"` |

The CLI is not run by tests. The QA gate checks it with `tsc` and `biome ci` only.
