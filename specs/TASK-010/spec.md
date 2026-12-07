# Spec: TASK-010 Sandboxed file router (no delete)

## Context
`FileRouter` is the only code in the harness that changes the file system. Given the name of an invoice in
`<root>/incoming/` and a target path (built by `RoutingPathBuilder`, TASK-007), it files a copy of the invoice under
the target and then moves the untouched original to `<root>/processed_originals/`. It re-checks every path as a second
line of defence, never overwrites, never deletes, uses no shell, and refuses anything outside its output folders
(`sorted/`, `pending_approval/`, `needs_manual_review/`), including through symbolic links.

## User stories
- As the harness operator, I want each processed invoice filed under its target path and its original archived, so
  `incoming/` holds only unprocessed invoices.
- As the security owner, I want the router unable to delete, overwrite or write outside its folders, so even a fully
  compromised agent cannot destroy or leak company documents through it.

## Behaviour
- `new FileRouter(rootDir)`: `rootDir` is an absolute path to an existing directory.
- `route(originalFileName, targetPath)` resolves to a `RouteResult`. The checks run in the task's order; the first
  failing one is the result:
  1. bare `.pdf` file name, else `"invalid original file name"`;
  2. `incoming/<name>` is a regular file (not a link, not a directory), else `"original not found in incoming/"`;
  3. target is a relative `/`-separated path without `..`, `\` or `//`, ending in `.pdf`, under one of the three
     output folders, else `"target path is outside the allowed folders"`;
  4. no symbolic link among the target's folders (see decisions.md D3), missing folders created, copy written without
     overwriting, `_2`…`_99` inserted before `.pdf` for a taken name, else `"no free target name"`;
  5. original renamed into `processed_originals/` (created if missing) with the same name rule (see D4).
- On success: `{ ok: true, storedAs, originalArchivedAs }`, both relative to the root with `/` separators.
- Case-sensitivity of `.pdf`: D1. `..` handling: D2. Unexpected file system errors: D5.

## Acceptance criteria
See `acceptance.feature`: @AC1–@AC7 are the task's criteria 1–7; @AC8–@AC15 are edge cases of the stated rules.

## Edge cases
- A name check and a target check both failing: the name error wins (@AC12); a missing original wins over a bad
  target (@AC12).
- Directory or symbolic link in `incoming/` named like the original (@AC10).
- All 100 target names taken (@AC13); all archive names taken (@AC14, D4).
- A symbolic link pointing inside the root is refused as well (@AC15, D3).

## Out of scope
Concurrent processes, Windows path forms, cross-device moves, symbolic links at `incoming/` or
`processed_originals/` themselves.
