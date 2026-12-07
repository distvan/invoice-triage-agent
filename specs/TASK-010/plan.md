# Plan: TASK-010 Sandboxed file router (no delete)

## Files
- Create `src/file-router.ts`: `export type RouteResult` (exactly as the task gives it) and `export class FileRouter`
  (named exports, no default export).
- Create `tests/file-router.test.ts`: `node:test` tests.
- Nothing else changes (no protected file, no new package; only `node:` built-ins).

## Design (`src/file-router.ts`)

```ts
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, realpath, rename } from "node:fs/promises";
import { join } from "node:path";

export type RouteResult = { ok: true; storedAs: string; originalArchivedAs: string } | { ok: false; error: string };

const ALLOWED_TARGET = /^(sorted|pending_approval|needs_manual_review)\//;
const MAX_SUFFIX = 99;

/** Files incoming invoices into fixed output folders; it can never delete, overwrite or leave its root. */
export class FileRouter {
  private readonly rootDir: string;           // declared field, assigned in the constructor (no parameter property)
  /** Creates a router working inside `rootDir`, an absolute path of an existing directory. */
  constructor(rootDir: string)
  /** Files a copy of `incoming/<originalFileName>` under `targetPath`, then moves the original to `processed_originals/`. */
  async route(originalFileName: string, targetPath: string): Promise<RouteResult>
}
```

Module-level helpers (not exported):
- `function errorCode(error: unknown): string | undefined`: `error instanceof Error && "code" in error &&
  typeof error.code === "string" ? error.code : undefined`.
- `function candidate(relPath: string, n: number): string`: `n === 1 ? relPath : `${relPath.slice(0, -4)}_${n}.pdf``
  (relPath always ends in `.pdf`).
- `function toAbsolute(root: string, relPath: string): string`: `join(root, ...relPath.split("/"))`.
- Three result constants or literal strings: `"invalid original file name"`, `"original not found in incoming/"`,
  `"target path is outside the allowed folders"`, `"no free target name"`.

`route` steps, in this order, returning `{ ok: false, error }` at the first failure:
1. **Name**: valid iff `endsWith(".pdf")` (case-sensitive, D1) and no `/`, no `\\`, no `\0`, and not `.` / `..`.
2. **Original**: `const source = join(rootDir, "incoming", originalFileName)`; `lstat(source)` inside `try`; any
   error → not found (D5); `!stats.isFile()` → not found (`lstat` reports a link as a link, so links and directories
   fail here).
3. **Target syntax**: valid iff `ALLOWED_TARGET.test(targetPath)` and `endsWith(".pdf")` and no `..` substring (D2),
   no `\\`, no `//`. (The prefix regex already rules out absolute paths.)
4. **Folder safety (D3), before anything is written**: `folders = targetPath.split("/").slice(0, -1)` (≥ 1 element).
   For `i = 1..folders.length`: `lstat(join(rootDir, ...folders.slice(0, i)))`; on `ENOENT` stop the walk (the rest
   will be created); other errors rethrow (D5); `isSymbolicLink()` → outside-folders error. Then
   `await mkdir(parent, { recursive: true })` with `parent = join(rootDir, ...folders)`. Then
   `if (await realpath(parent) !== join(await realpath(rootDir), ...folders))` → outside-folders error (comparing to
   the real root lets the root itself be a link).
5. **Copy**: for `n = 1..MAX_SUFFIX`: `rel = candidate(targetPath, n)`;
   `await copyFile(source, toAbsolute(rootDir, rel), constants.COPYFILE_EXCL)`; success → `storedAs = rel`, break;
   `errorCode === "EEXIST"` → next n; other errors rethrow. None free → `"no free target name"` (nothing written).
6. **Archive**: `await mkdir(join(rootDir, "processed_originals"), { recursive: true })`. For `n = 1..MAX_SUFFIX`:
   `rel = candidate(`processed_originals/${originalFileName}`, n)`; `lstat(toAbsolute(rootDir, rel))`: exists → next n;
   `ENOENT` → `await rename(source, toAbsolute(rootDir, rel))`, return
   `{ ok: true, storedAs, originalArchivedAs: rel }`; other errors rethrow. (`rename` replaces an existing file, so
   the existence check before it is what prevents overwriting.) None free → `"no free target name"`, copy and
   original stay (D4).

Rules: no `unlink`, `rm`, `truncate`, `writeFile`, `open` with a write flag, `child_process` or shell anywhere in the
file. `storedAs`/`originalArchivedAs` are built from the `/`-separated strings, never from `path.relative`. No `any`,
no `!`, no `enum`, no parameter properties; `/** */` on the class, constructor and `route`.

## Testing approach (`tests/file-router.test.ts`)
Imports: `assert from "node:assert/strict"`, `{ test } from "node:test"`, `{ lstat, mkdir, mkdtemp, readdir, readFile,
rm, symlink, writeFile } from "node:fs/promises"`, `{ tmpdir } from "node:os"`, `{ join } from "node:path"`,
`{ FileRouter } from "../src/file-router.ts"`.

Helpers (test file only):
- `async function withRoot(body: (root: string) => Promise<void>): Promise<void>`: `root = await mkdtemp(join(tmpdir(),
  "file-router-"))`, `await mkdir(join(root, "incoming"))`, run `body` in `try`, `finally await rm(root, { recursive:
  true, force: true })` (`rm` does not follow links). Every test gets its own root.
- `async function put(root, rel, text)`: create parent folders, `writeFile(join(root, ...rel.split("/")), text)`.
- `async function exists(path): Promise<boolean>`: `lstat` in try, `false` on error.
- Symlink tests take the test context `t`: wrap `symlink(target, link, "dir")` in `try`; on error
  `t.skip("symbolic links cannot be created on this platform")` and return.

Put the `@ACn` id in each test name and write every quoted feature value literally in the test source (including
`"incoming"`, `"sorted"`, `"pending_approval"`, `"needs_manual_review"`, `"folder.pdf"`, `"incoming/folder.pdf"`,
`"sorted/a_2.pdf"`, `"sorted/a_99.pdf"`, `"processed_originals/scan_0042_99.pdf"` and every Examples value), e.g. as
the paths used in setup or extra `exists` assertions.

| Scenario | Test |
|---|---|
| @AC1 | put `"incoming/scan_0042.pdf"`; route to the long `sorted/2026/...NC-98421.pdf` path; `deepEqual` `{ ok: true, storedAs: <path>, originalArchivedAs: "processed_originals/scan_0042.pdf" }`; bytes of copy equal the original's text; `exists(incoming/scan_0042.pdf)` false; archived file exists. |
| @AC2 | route a first invoice (`scan_0042.pdf`, text A) to the long path, then `scan_0043.pdf` (text B) to the same path; second `storedAs` is the `..._NC-98421_2.pdf` path; original target still reads A, `_2` reads B. |
| @AC3 | `route("../secret.pdf", "sorted/a.pdf")` deep-equals `{ ok: false, error: "invalid original file name" }`. |
| @AC4 | loop over `"../public/a.pdf"`, `"processed_originals/a.pdf"`, `"sorted/a.txt"`: each deep-equals the outside-folders error and `incoming/scan_0042.pdf` still exists. |
| @AC5 | `route("missing.pdf", "sorted/a.pdf")` deep-equals the not-found error. |
| @AC6 | `outside = await mkdtemp(...)` (removed in `finally`); `symlink(outside, join(root, "sorted"), "dir")` (skip on error); route to `"sorted/a.pdf"` → outside-folders error; `readdir(outside)` is `[]`; original still in incoming. |
| @AC7 | put `"processed_originals/scan_0042.pdf"` (text X) and the original; route to `"sorted/a.pdf"`; `originalArchivedAs` is `"processed_originals/scan_0042_2.pdf"`; the old file still reads X. |
| @AC8 | loop over `"a/scan.pdf"`, `".."`, `"scan.txt"`, `"scan.PDF"` → invalid-name error. |
| @AC9 | `"a\\scan.pdf"` and `"scan\u0000.pdf"` → invalid-name error. |
| @AC10 | `mkdir(incoming/folder.pdf)`; `route("folder.pdf", "sorted/a.pdf")` → not-found error. Also (same test or separate, skipped if links fail) a symbolic link `incoming/link.pdf` to a real file → not-found error. |
| @AC11 | loop over the seven Examples targets → outside-folders error each. |
| @AC12 | `route("../secret.pdf", "../x.pdf")` → invalid-name; `route("missing.pdf", "../x.pdf")` → not-found. |
| @AC13 | put `"sorted/a.pdf"` and `sorted/a_2.pdf` … `sorted/a_99.pdf` (loop, assert `"sorted/a_99.pdf"` exists); route → `"no free target name"`; original still in incoming; no `sorted/a_100.pdf`. |
| @AC14 | put `"processed_originals/scan_0042.pdf"` and `_2` … `_99` (assert `"processed_originals/scan_0042_99.pdf"` exists); route to `"needs_manual_review/a.pdf"` → `"no free target name"`; `needs_manual_review/a.pdf` exists; original still in incoming (D4). |
| @AC15 | `mkdir(root/needs_manual_review)`; `symlink(that, root/pending_approval, "dir")` (skip on error); route to `"pending_approval/a.pdf"` → outside-folders error; `readdir(needs_manual_review)` is `[]` (D3). |
| D1 | @AC8 (`scan.PDF`), @AC11 (`sorted/a.PDF`). D2: @AC11 (`sorted/a..b.pdf`). D3: @AC6, @AC15. D4: @AC14. D5: not tested (needs failing file systems; the task says no extra test). |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`) and `biome ci` must all pass.
