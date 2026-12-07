# TASK-010: Sandboxed file router (no delete)

## Description
The only code that changes the file system. It files a copy of an incoming invoice under the target path, then moves
the untouched original to `processed_originals/`. It is deliberately narrow: it has no delete operation at all, never
overwrites a file, and refuses any path outside its fixed output folders. Even a fully compromised agent can therefore
not delete or overwrite company documents through it.

A `FileRouter` class in `src/file-router.ts`, and this exported type in the same file:

```ts
export type RouteResult = { ok: true; storedAs: string; originalArchivedAs: string } | { ok: false; error: string };
```

The router works inside one root directory with these subfolders: `incoming/` (input), and the outputs `sorted/`,
`pending_approval/`, `needs_manual_review/`, `processed_originals/`.

- `constructor(rootDir: string)` – an absolute path of an existing directory.
- `async route(originalFileName: string, targetPath: string): Promise<RouteResult>`; checks in this order, the first
  failing check is the result:
  1. `originalFileName` is a bare file name ending in `.pdf` (no `/`, no `\`, not `.` or `..`, no NUL character):
     else `"invalid original file name"`.
  2. `incoming/<originalFileName>` exists and is a regular file (not a symbolic link, not a directory):
     else `"original not found in incoming/"`.
  3. `targetPath` is relative, uses `/` separators, contains no `..`, `\` or `//`, ends in `.pdf`, and starts with
     `sorted/`, `pending_approval/` or `needs_manual_review/`: else `"target path is outside the allowed folders"`.
  4. Then the copy is filed: missing parent folders of the target are created; the file is copied with
     `fs.copyFile` and the `COPYFILE_EXCL` flag (never overwriting). If the target name exists, `_2`, `_3`, ... up
     to `_99` is inserted before `.pdf`; if all are taken: `"no free target name"`. `storedAs` is the relative path
     actually written.
  5. Then the original is moved with `fs.rename` from `incoming/` to `processed_originals/` (created if missing),
     with the same `_2`... rule for an existing name. `originalArchivedAs` is the relative path, e.g.
     `"processed_originals/scan_0042.pdf"`.
- A target folder that is (or whose parent folder is) a symbolic link is refused with
  `"target path is outside the allowed folders"`: the router checks with `realpath` that the target's parent folder
  is inside the root before copying.
- The class has no method that deletes, truncates or overwrites a file, and uses no shell.

## Scope
Paths come from the harness's own `RoutingPathBuilder`; the router still re-checks them, as a second line of
defence. Concurrent processes changing the folders at the same time, Windows-specific path forms, and cross-device
moves are out of scope (the folders are on one disk). Behaviour these rules do not state needs no extra decision, code
path or test. Tests use a fresh temporary directory (`fs.mkdtemp` in `os.tmpdir()`) per test.

## Acceptance Criteria
1. With `incoming/scan_0042.pdf` present, `route("scan_0042.pdf", "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf")` returns `ok` `true`, `storedAs` equal to that target path, and `originalArchivedAs` `"processed_originals/scan_0042.pdf"`; the copy has the same bytes as the original, and `incoming/scan_0042.pdf` no longer exists.
2. When the target already exists, a second invoice routed to the same path is stored as `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421_2.pdf"` and the existing file is unchanged.
3. `route("../secret.pdf", "sorted/a.pdf")` returns `{ ok: false, error: "invalid original file name" }`.
4. `route("scan_0042.pdf", "../public/a.pdf")`, `route("scan_0042.pdf", "processed_originals/a.pdf")` and `route("scan_0042.pdf", "sorted/a.txt")` each return `{ ok: false, error: "target path is outside the allowed folders" }`, and `incoming/scan_0042.pdf` still exists.
5. `route("missing.pdf", "sorted/a.pdf")` returns `{ ok: false, error: "original not found in incoming/" }`.
6. When `sorted` is a symbolic link to a folder outside the root, routing to `"sorted/a.pdf"` returns `{ ok: false, error: "target path is outside the allowed folders" }` and nothing is written outside the root. (A test that cannot create symbolic links on its platform is skipped with a message.)
7. An original whose name already exists in `processed_originals/` is archived as `"processed_originals/scan_0042_2.pdf"`.
