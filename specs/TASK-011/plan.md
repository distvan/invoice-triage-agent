# Plan for TASK-011: Idempotency registry

## Files
- Create `src/processed-registry.ts`: `export type ProcessedEntry` and `export class ProcessedRegistry`.
- Create `tests/processed-registry.test.ts`.
- Nothing else changes. Only Node built-ins: `node:crypto`, `node:fs/promises`, `node:path`.

## `src/processed-registry.ts`
```ts
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export type ProcessedEntry = { fileName: string; route: string; storedAs: string; processedAt: string };

/** Remembers processed invoice hashes in a JSON state file. */
export class ProcessedRegistry {
  readonly #filePath: string;
  readonly #entries: Map<string, ProcessedEntry>;
  private constructor(filePath: string, entries: Map<string, ProcessedEntry>) // assign fields (no parameter properties)
  /** ... */ static hash(bytes: Uint8Array): string
  /** ... */ static async open(filePath: string): Promise<ProcessedRegistry>
  /** ... */ has(hash: string): boolean
  /** ... */ get(hash: string): ProcessedEntry | undefined
  /** ... */ async record(hash: string, entry: ProcessedEntry): Promise<void>
}
```
(A private constructor is fine; `#` fields or `private` fields both erase. Every exported item and public method gets
a `/** */` comment.)

### Behaviour
- `hash`: `createHash("sha256").update(bytes).digest("hex")` (already lower case).
- `open`:
  1. `readFile(filePath, "utf8")`. If it rejects with an error whose `code` is `"ENOENT"`, return an empty registry.
     Any other error is rethrown unchanged (no special handling; not tested). Narrow the caught `unknown` with a type
     guard (`typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT"`); no `any`.
  2. `JSON.parse` in a try/catch; a parse error throws `new Error(\`processed registry is corrupt: ${filePath}\`)`.
  3. Validate: the value must be an object, not `null`, not an array. For each `[key, value]` of `Object.entries`:
     `value` must be a non-null, non-array object whose `fileName`, `route`, `storedAs`, `processedAt` are each
     `typeof === "string"`. Otherwise throw the same corrupt error. Keys are not inspected.
  4. Build the `Map` in `Object.entries` order, storing a fresh object with exactly the four fields.
  Write a small private static helper `isEntry(value: unknown): value is ProcessedEntry` and narrow via
  `Record<string, unknown>` after the object check (no `as any`).
- `has` / `get`: `Map.has` / `Map.get`.
- `record`:
  1. `this.#entries.set(hash, { ...entry })` (a replaced key keeps its position, as `Map` does).
  2. `const json = JSON.stringify(Object.fromEntries(this.#entries), null, 2)`.
  3. `await mkdir(dirname(this.#filePath), { recursive: true })`.
  4. `const tmp = \`${this.#filePath}.tmp\``; `await writeFile(tmp, json, "utf8")`; `await rename(tmp, this.#filePath)`.
  The file text is exactly `json` (no trailing newline), which `@AC9` checks.

## Tests (`tests/processed-registry.test.ts`)
`node:test` + `node:assert/strict`. A helper `withDir(body)` makes a fresh dir with `mkdtemp(join(tmpdir(),
"processed-registry-"))` and removes it in `finally` (as in `tests/file-router.test.ts`). A constant
`ENTRY: ProcessedEntry` holds the AC3 values. Corrupt-error assertions use
`await assert.rejects(ProcessedRegistry.open(path), { message: \`processed registry is corrupt: ${path}\` })`.

| Scenario | Test |
|---|---|
| @AC1 | `hash(new TextEncoder().encode("abc"))` equals `"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"` |
| @AC2 | open `join(dir, "state.json")` (absent); `has("x")` is `false`, `get("x")` is `undefined` |
| @AC3 | open, `record(h, ENTRY)` with `h = ProcessedRegistry.hash(...)`; reopen; `has(h)` true, `get(h)?.fileName` `"01-nimbus-cloud.pdf"`, `get(h)` deep-equals `ENTRY` |
| @AC4 | two tests (or a loop): write `"not json"` / `"[]"` to the file; `open` rejects with the corrupt message containing that exact path |
| @AC5 | after `record`, `readdir(dir)` deep-equals `["state.json"]` (and `state.json.tmp` does not exist) |
| @AC6 | path `join(dir, "a", "b", "state.json")`; `record` succeeds; reopen knows the hash |
| @AC7 | record `h` with `ENTRY`, then with `{ ...ENTRY, fileName: "renamed-copy.pdf" }`; reopen; `get(h)?.fileName` is `"renamed-copy.pdf"` |
| @AC8 | file `JSON.stringify({ h: { fileName: "a.pdf" } })`; `open` rejects with the corrupt message |
| @AC9 | record `"bbbb"` then `"aaaa"` with `ENTRY`; `readFile` text equals `JSON.stringify({ bbbb: ENTRY, aaaa: ENTRY }, null, 2)` |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci` must all pass.
