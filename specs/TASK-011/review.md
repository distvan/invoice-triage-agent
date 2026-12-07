VERDICT: PASS

# Review of TASK-011: Idempotency registry

Code: `src/processed-registry.ts` (`export type ProcessedEntry`, `export class ProcessedRegistry`).
Tests: `tests/processed-registry.test.ts` (`node:test` + `node:assert/strict`, a fresh temporary directory per test via `withDir`).

## Acceptance scenarios
- [x] @AC1 The hash is the lower-case hex SHA-256 of the bytes: `hash` uses `createHash("sha256").update(bytes).digest("hex")`. Test "AC1" asserts `assert.equal(ProcessedRegistry.hash(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")`.
- [x] @AC2 A missing state file gives an empty registry: on `ENOENT`, `open` returns an empty registry. Test "AC2" opens the absent `join(dir, "state.json")` and asserts `assert.equal(registry.has("x"), false);`.
- [x] @AC3 A recorded entry is found by a newly opened registry: test "AC3" records the exact AC3 entry (`"01-nimbus-cloud.pdf"`, `"auto"`, `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`, `"2026-12-06T10:00:00.000Z"`), reopens the file and asserts `assert.equal(reopened.has(h), true);` and `assert.equal(reopened.get(h)?.fileName, "01-nimbus-cloud.pdf");`.
- [x] @AC4 A corrupt state file stops the run (`"not json"`, `"[]"`): a `JSON.parse` failure and a top-level array (`#isRecord` rejects arrays) both throw the corrupt error. The test loop over `["not json", "[]"]` writes each content and asserts `await assert.rejects(ProcessedRegistry.open(path), { message: \`processed registry is corrupt: ${path}\` });`, using the actual path.
- [x] @AC5 Saving leaves no temporary file behind: `record` writes `<filePath>.tmp` and renames it over `<filePath>`. Test "AC5" asserts `assert.deepEqual(await readdir(dir), ["state.json"]);` (so the state file exists) and `assert.equal(await exists(\`${path}.tmp\`), false);`.
- [x] @AC6 Missing parent folders of the state file are created: `record` calls `mkdir(dirname(...), { recursive: true })`. Test "AC6" uses `join(dir, "a", "b", "state.json")` and asserts `assert.equal(await exists(path), true);` and `assert.equal(reopened.has("abcd"), true);`.
- [x] @AC7 Recording a known hash replaces its entry: `Map.set` replaces the entry. Test "AC7" records `ENTRY`, then `{ ...ENTRY, fileName: "renamed-copy.pdf" }`, and asserts `assert.equal(reopened.get("abcd")?.fileName, "renamed-copy.pdf");`.
- [x] @AC8 An entry without all four string fields is corrupt: `#isEntry` requires all four fields to be strings. Test "AC8" writes `JSON.stringify({ h: { fileName: "a.pdf" } })` and asserts `await assert.rejects(ProcessedRegistry.open(path), { message: \`processed registry is corrupt: ${path}\` });`.
- [x] @AC9 The state file is 2-space indented JSON with entries in insertion order: `record` writes `JSON.stringify(Object.fromEntries(this.#entries), null, 2)`. Test "AC9" records `"bbbb"` and then `"aaaa"`, and asserts `assert.equal(text, JSON.stringify({ bbbb: ENTRY, aaaa: ENTRY }, null, 2));`.

## Task criteria not covered by a scenario
- [x] API shape: `ProcessedEntry` has exactly the four string fields as specified; the `static hash`, `static async open`, `has`, `get` and `async record` signatures match the task.

## Constitution and stack rules
- [x] One exported class in `src/processed-registry.ts`, a named export (not default), and `.ts` and `node:` imports.
- [x] Only erasable syntax: a private constructor that assigns `#` fields, with no parameter properties, `enum` or `namespace`. There is no `any` and no non-null assertion; the caught `unknown` is narrowed with a type guard.
- [x] `/** */` comments on the exported class, the exported type and every public method.
- [x] Only Node built-ins are used (`node:crypto`, `node:fs/promises`, `node:path`). There is a `node:test` test file for the class.

## Decisions
- `decisions.md` records no decisions ("None."). This task's behaviour does not touch any earlier task's decisions.
