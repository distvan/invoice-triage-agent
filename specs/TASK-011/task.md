# TASK-011: Idempotency registry

## Description
Re-running the agent on the same folder must not file an invoice twice, even if the same PDF arrives again under
another name. The harness identifies an invoice by the SHA-256 hash of its bytes and remembers which hashes it has
processed, in a small JSON state file. A corrupt state file stops the run (fail closed) instead of silently
processing everything again.

A `ProcessedRegistry` class in `src/processed-registry.ts`, and this exported type in the same file:

```ts
export type ProcessedEntry = { fileName: string; route: string; storedAs: string; processedAt: string };
```

- `static hash(bytes: Uint8Array): string` – the lower-case hex SHA-256 of the bytes (`node:crypto`).
- `static async open(filePath: string): Promise<ProcessedRegistry>` – loads the JSON file; a missing file gives an
  empty registry. A file that is not valid JSON, or whose top-level value is not an object mapping hashes to entries
  with the four string fields, throws an `Error` `"processed registry is corrupt: <filePath>"`.
- `has(hash: string): boolean` and `get(hash: string): ProcessedEntry | undefined`.
- `async record(hash: string, entry: ProcessedEntry): Promise<void>` – adds or replaces the entry and saves the whole
  registry: the JSON (2-space indented, keys in insertion order) is written to `<filePath>.tmp` and then renamed over
  `<filePath>`, so a crash never leaves a half-written file. Missing parent folders are created.

## Scope
One process uses a registry at a time; locking and concurrent writers are out of scope. Behaviour these rules do not
state needs no extra decision, code path or test. Tests use a fresh temporary directory per test.

## Acceptance Criteria
1. `ProcessedRegistry.hash(new TextEncoder().encode("abc"))` is `"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"`.
2. Opening a missing file gives a registry where `has("x")` is `false`.
3. After `record(h, { fileName: "01-nimbus-cloud.pdf", route: "auto", storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf", processedAt: "2026-12-06T10:00:00.000Z" })`, a newly opened registry on the same file has `has(h)` `true` and `get(h)?.fileName` `"01-nimbus-cloud.pdf"`.
4. Opening a file that contains `"not json"` throws `"processed registry is corrupt: <path>"` with the actual path; a file containing `[]` throws the same error.
5. After `record`, no `<filePath>.tmp` file is left behind.
