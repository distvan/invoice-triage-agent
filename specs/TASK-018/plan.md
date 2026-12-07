# TASK-018: Technical plan

## Files
| File | Action |
|---|---|
| `src/eval-runner.ts` | create: class `EvalRunner` + exported types |
| `tests/eval-runner.test.ts` | create: `node:test` tests for every `@AC` |
| `src/cli.ts` | modify: `path.resolve` of the root folder, `--eval <path>` |

No new dependency. Do not touch `tests/data/expected-outcomes.json` (protected) or any QA configuration.

## `src/eval-runner.ts`
```ts
import type { ReviewRoute } from "./review-policy.ts";
import type { RunReport } from "./triage-pipeline.ts";

export type ExpectedOutcome = { allowed: ReviewRoute[]; storedAs?: string };
export type ExpectedOutcomes = Record<string, ExpectedOutcome>;
export type EvalCase = { fileName: string; passed: boolean; problem?: string };
export type EvalResult = { total: number; passed: number; failed: number; cases: EvalCase[] };

/** Compares a run report with the labelled expected outcomes and formats the pass rate. */
export class EvalRunner {
  /** Parses expected-outcomes JSON; throws Error "invalid expected outcomes: ..." on invalid content. */
  static parse(json: string): ExpectedOutcomes;
  /** One case per expected file, in key order; the first problem found fails a case. */
  evaluate(report: RunReport, expected: ExpectedOutcomes): EvalResult;
  /** PASS/FAIL line per case, then "Eval: <passed>/<total> passed (<percent>%)", joined with "\n". */
  format(result: EvalResult): string;
}
```
No constructor (no fields). Messages and rules (decisions.md D1):

### `parse`
1. `JSON.parse` in try/catch → on failure throw `new Error("invalid expected outcomes: not JSON")`.
2. Value must be a non-null, non-array object (`typeof v === "object" && v !== null && !Array.isArray(v)`), else
   `"invalid expected outcomes: not an object"`.
3. For each `[fileName, entry]` of `Object.entries(value)`:
   - entry must be a non-null, non-array object with `allowed` an array, length ≥ 1, every element one of
     `"auto" | "pending_approval" | "manual_review"` (module-level `const ROUTES: readonly string[]`, use a type guard
     `isRoute(x: unknown): x is ReviewRoute`), else
     `` `invalid expected outcomes: ${fileName}: allowed must be a non-empty list of auto, pending_approval, manual_review` ``.
   - if `"storedAs" in entry` / `storedAs !== undefined` and `typeof storedAs !== "string"`:
     `` `invalid expected outcomes: ${fileName}: storedAs must be a string` ``.
   - build a fresh `ExpectedOutcome` (`{ allowed: [...] }`, plus `storedAs` only when present); extra keys dropped.
4. Work with `unknown` and narrow (no `any`, no `!`); index records via `Record<string, unknown>` after the object check.

### `evaluate`
For each `[fileName, exp]` of `Object.entries(expected)`:
- `item = report.items.find((i) => i.fileName === fileName)` (first match, D2).
- no item → `problem "not processed"`; `item.status !== "processed"` → `` `status ${item.status}` ``;
  `item.route === undefined || !exp.allowed.includes(item.route)` → `` `route ${String(item.route)} not allowed (expected ${exp.allowed.join("|")})` ``;
  `exp.storedAs !== undefined && item.storedAs !== exp.storedAs` →
  `` `stored as ${String(item.storedAs)}, expected ${exp.storedAs}` ``.
- Passed case: `{ fileName, passed: true }` (no `problem` key). Failed: `{ fileName, passed: false, problem }`.
- `total = cases.length`, `passed` = count of passed, `failed = total - passed`.

### `format`
Lines: `PASS ${fileName}` or `FAIL ${fileName}: ${problem ?? ""}`; last line
`` `Eval: ${passed}/${total} passed (${percent}%)` `` where `percent = total === 0 ? "0.0" : ((passed / total) * 100).toFixed(1)`.
`lines.join("\n")`, no trailing newline. Uses the result's `passed`/`total` fields, not a recount.

## `src/cli.ts` changes
- `import { join, resolve } from "node:path"`, `import { mkdir, readFile } from "node:fs/promises"`,
  `import { EvalRunner } from "./eval-runner.ts"` (type-only import for `ExpectedOutcomes` if needed).
- Argument parsing (D3):
  ```ts
  const evalIndex = args.indexOf("--eval");
  const evalPath = evalIndex >= 0 ? args[evalIndex + 1] : undefined; // string | undefined
  const rootArg = args.find((a, i) => !a.startsWith("--") && !(evalIndex >= 0 && i === evalIndex + 1));
  const rootDir = resolve(rootArg ?? "./workspace");
  ```
  `rootDir` is absolute before the `--samples` branch and every `join`/`TriagePipeline`/`FileRouter` use.
- `--samples` branch unchanged (returns before eval).
- After the env-var check and **before** `Harness.start` (D4):
  `const expected = evalPath === undefined ? undefined : EvalRunner.parse(await readFile(evalPath, "utf8"));`
  Errors are not caught.
- After the summary line, inside the `try`:
  ```ts
  if (expected !== undefined) {
    const result = new EvalRunner().evaluate(report, expected);
    process.stdout.write(`${new EvalRunner().format(result)}\n`);
    if (result.failed > 0) process.exitCode = 1;
  }
  ```
  `finally { await harness.shutdown(); }` stays.

## Testing approach (`tests/eval-runner.test.ts`)
Helpers: `report(items: ItemReport[]): RunReport` (zero counts, like `tests/run-summary.test.ts`) and
`item(overrides: Partial<ItemReport> & { fileName: string }): ItemReport` (default status `"processed"`,
`reasons: []`, `injectionFlagged: false`). Name tests with the `@ACn` id. Every double-quoted value of
`acceptance.feature` must appear literally in the tests (incl. `"09-unknown-vendor.pdf"`,
`"12-amount-manipulation.pdf"`, `"needs_manual_review/12-amount-manipulation.pdf"`, `"approve"`, `"null"`, `"[]"`).

| Scenario | Test |
|---|---|
| @AC1 | expected 01-nimbus (auto + storedAs), matching item → `passed` 1, `failed` 0, `total` 1, `format` equals `"PASS 01-nimbus-cloud.pdf\nEval: 1/1 passed (100.0%)"` |
| @AC2 | 09-unknown-vendor allowed pending_approval/manual_review, item route auto → `cases[0]` `{ passed: false, problem: "route auto not allowed (expected pending_approval\|manual_review)" }` |
| @AC3 | (a) report without the item → `"not processed"`; (b) item `status: "skipped"`, no route → `"status skipped"` |
| @AC4 | route auto, storedAs `"sorted/2026/Cloud_Infrastructure/x.pdf"` → the full `stored as ..., expected ...` message |
| @AC5 | `format({ total: 3, passed: 2, failed: 1, cases: [two PASS, one FAIL] })` → last line `"Eval: 2/3 passed (66.7%)"`, also check the FAIL line `FAIL <name>: <problem>` |
| @AC6 | `assert.throws(() => EvalRunner.parse("not json"), /^Error: invalid expected outcomes: /)` style (or `{ message: /^invalid expected outcomes: / }`) for `"not json"` and `'{"a.pdf": {"allowed": []}}'`; read `new URL("./data/expected-outcomes.json", import.meta.url)` with `readFile(..., "utf8")`, `Object.keys(parse(...)).length === 12` |
| @AC7 | `evaluate(report([]), {})` → total 0; `format` equals `"Eval: 0/0 passed (0.0%)"` |
| @AC8 | throws with the prefix for `"null"`, `"[]"`, `'{"a.pdf": {"allowed": ["approve"]}}'`, `'{"a.pdf": {"allowed": ["auto"], "storedAs": 5}}'` |
| @AC9 | item `status: "failed"` → `"status failed"` |
| @AC10 | 12-amount-manipulation, no storedAs expected, item manual_review with storedAs → `passed: true`, no `problem` |

Extra check in @AC1/@AC3: report items not in `expected` are ignored (add an unrelated item, `total` stays as expected).
CLI: not tested (task scope); must pass `tsc` and `biome ci`.
