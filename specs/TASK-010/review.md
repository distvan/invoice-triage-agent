VERDICT: PASS

# Review: TASK-010 Sandboxed file router (no delete)

`src/file-router.ts` exports `RouteResult` (exactly as the task gives it) and `FileRouter` by name. The checks run in the task's order: name, original (`lstat` + `isFile`), target syntax, link walk + `mkdir` + `realpath`, copy with `COPYFILE_EXCL` and `_2`…`_99`, then archive via `lstat` existence check + `rename`. The module imports only `copyFile`, `lstat`, `mkdir`, `realpath` and `rename`. There is no `unlink`, `rm`, `truncate`, `writeFile` or `child_process`, and no shell. The class, constructor and `route` have `/** */` comments. There is no `any`, no `!`, no `enum` and no parameter property. Each test uses a fresh `mkdtemp` root.

## Acceptance scenarios
- [x] @AC1 An invoice is filed and its original archived: test "@AC1 …" does `assert.deepEqual(result, { ok: true, storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf", originalArchivedAs: "processed_originals/scan_0042.pdf" })`. It then checks the bytes with `assert.equal(await readFile(abs(root, LONG_TARGET), "utf8"), "%PDF original bytes")` and the move with `assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), false)`.
- [x] @AC2 An existing target is never overwritten: test "@AC2 …" has `storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421_2.pdf"` inside its `deepEqual`, and `assert.equal(await readFile(abs(root, LONG_TARGET), "utf8"), "first invoice")` shows the existing file is unchanged.
- [x] @AC3 An original name with a path is refused: `assert.deepEqual(result, { ok: false, error: "invalid original file name" })` after `route("../secret.pdf", "sorted/a.pdf")`.
- [x] @AC4 A target outside the allowed folders is refused: the test loops over `["../public/a.pdf", "processed_originals/a.pdf", "sorted/a.txt"]` with `assert.deepEqual(result, { ok: false, error: "target path is outside the allowed folders" }, target)` and `assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true)`.
- [x] @AC5 A missing original is reported: `assert.deepEqual(result, { ok: false, error: "original not found in incoming/" })` after `route("missing.pdf", "sorted/a.pdf")`.
- [x] @AC6 A symbolic link out of the root is refused: `sorted` is linked to `outside`. The test checks `assert.deepEqual(result, OUTSIDE)` (the outside-folders error) and `assert.deepEqual(await readdir(outside), [])`. It is skipped with a message only if `symlink` fails.
- [x] @AC7 An archived name that is taken gets a suffix: `originalArchivedAs: "processed_originals/scan_0042_2.pdf"` in the `deepEqual`, plus `assert.equal(await readFile(abs(root, "processed_originals/scan_0042.pdf"), "utf8"), "older original")`.
- [x] @AC8 Original names that are not bare pdf file names are refused: the test loops over `["a/scan.pdf", "..", "scan.txt", "scan.PDF"]` with `assert.deepEqual(await router.route(name, "sorted/a.pdf"), INVALID, name)`.
- [x] @AC9 Backslash or NUL is refused: `assert.deepEqual(await router.route("a\\scan.pdf", "sorted/a.pdf"), INVALID)` and `assert.deepEqual(await router.route("scan\u0000.pdf", "sorted/a.pdf"), INVALID)`.
- [x] @AC10 A directory in incoming is not an original: `mkdir(abs(root, "incoming/folder.pdf"))` and then `assert.deepEqual(result, NOT_FOUND)` for `route("folder.pdf", "sorted/a.pdf")`. A second test covers the symbolic-link case.
- [x] @AC11 Other malformed target paths are refused: the test loops over all seven Examples values (`"/sorted/a.pdf"` … `"pending_approval/a.pdf.gz"`) with `assert.deepEqual(await router.route("scan_0042.pdf", target), OUTSIDE, target)`.
- [x] @AC12 The first failing check decides: `assert.deepEqual(await router.route("../secret.pdf", "../x.pdf"), { ok: false, error: "invalid original file name" })` and `assert.deepEqual(await router.route("missing.pdf", "../x.pdf"), { ok: false, error: "original not found in incoming/" })`.
- [x] @AC13 No free target name: `sorted/a.pdf` and `_2`…`_99` exist. The test checks `assert.deepEqual(result, { ok: false, error: "no free target name" })`, that the original is still in incoming, and that there is no `sorted/a_100.pdf`.
- [x] @AC14 No free archive name keeps the copy and the original: the test checks `assert.deepEqual(result, NO_FREE)`, then `assert.equal(await exists(abs(root, "needs_manual_review/a.pdf")), true)` and `assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true)`.
- [x] @AC15 A symbolic link inside the root is refused too: `pending_approval` is linked to `needs_manual_review`. The test checks `assert.deepEqual(result, OUTSIDE)` and `assert.deepEqual(await readdir(target), [])`.
- [x] Task: no delete, truncate or overwrite method, and no shell. The source imports none of these operations. `copyFile` uses `COPYFILE_EXCL`, and `rename` only runs after `lstat` reports `ENOENT` for the destination.
- [x] Constitution and stack rules: one exported class in `src/file-router.ts`, a named export, `.ts` imports, `node:test` + `node:assert/strict`, `/** */` docs, and only erasable syntax.

## Decisions
- [x] D1: `.pdf` is matched case-sensitively with `endsWith(".pdf")`. Covered by `"scan.PDF"` in @AC8 and `"sorted/a.PDF"` in @AC11.
- [x] D2: the target refuses `..` anywhere (`"sorted/a..b.pdf"` in @AC11). An original name refuses only exact `.`/`..`, and the test "D2 an original name containing .. is valid" asserts `originalArchivedAs: "processed_originals/a..b.pdf"`.
- [x] D3: the `lstat` walk refuses any link before `mkdir`, the `realpath` comparison uses the real root, and a root reached through a link works. Covered by @AC6, @AC15, both "D3 nested target …" tests (`readdir` stays `[]`) and "D3 the root may be reached through a symbolic link".
- [x] D4: `archive` returns undefined when every name is taken, and the result is then `"no free target name"` while the copy and the original stay in place. @AC14 asserts this.
- [x] D5: `lstat` failures on the original become not found. Other errors are rethrown, and the "D5 … rejects" tests cover a regular file where a target folder should be.

Earlier decisions: no conflict. TASK-007 guarantees paths without `..`, `\` or `//`, so D2's stricter target rule refuses nothing the path builder produces.
