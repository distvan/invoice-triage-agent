# TASK-011: Idempotency registry

## Context
Re-running the triage agent on the same folder must never file an invoice twice, even when the same PDF arrives
again under another name. The harness identifies an invoice by the SHA-256 hash of its bytes and keeps the hashes it
has processed in a small JSON state file. A corrupt state file stops the run (fail closed) instead of silently
re-processing everything.

## User stories
- As the harness, I want a stable content hash of a PDF, so that a renamed copy is recognised as the same invoice.
- As the harness, I want to ask whether a hash was already processed and how, so that I can skip it.
- As the operator, I want the state file to be written atomically and a corrupt one to stop the run, so that a crash
  or a damaged file never causes invoices to be filed twice.

## Public API (`src/processed-registry.ts`)
- `export type ProcessedEntry = { fileName: string; route: string; storedAs: string; processedAt: string };`
- `export class ProcessedRegistry` with:
  - `static hash(bytes: Uint8Array): string`: lower-case hex SHA-256 of the bytes.
  - `static async open(filePath: string): Promise<ProcessedRegistry>`: loads the JSON file; a missing file gives an
    empty registry; invalid JSON, or a top-level value that is not an object mapping hashes to entries with the four
    string fields, throws `Error("processed registry is corrupt: <filePath>")` (the path exactly as passed).
  - `has(hash: string): boolean`, `get(hash: string): ProcessedEntry | undefined`.
  - `async record(hash: string, entry: ProcessedEntry): Promise<void>`: adds or replaces the entry, then saves the
    whole registry as 2-space indented JSON (keys in insertion order) to `<filePath>.tmp` and renames it over
    `<filePath>`; missing parent folders are created.

## Acceptance criteria
See `acceptance.feature` (`@AC1`–`@AC5` are the task's criteria; `@AC6`–`@AC9` cover rules the task's description
states: missing parent folders, replacing an entry, an entry with a missing field, and the file format).

## Edge cases
- An empty JSON object `{}` is a valid, empty registry.
- `null`, a number, a string or an array at the top level is corrupt (the array case is `@AC4`).
- An entry that is not an object, or lacks one of the four fields, or has a non-string value in one, is corrupt.
- Recording a hash that is already present replaces its entry (`@AC7`).

## Out of scope
Locking and concurrent writers (one process uses a registry at a time). Behaviour these rules do not state gets no
extra code path or test (task scope). No decisions beyond the task: see `decisions.md`.
