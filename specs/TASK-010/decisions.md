# Decisions for TASK-010

D1: The `.pdf` ending is matched case-sensitively, for both the original file name and the target path: `"scan.PDF"`
gives `"invalid original file name"` and `"sorted/a.PDF"` gives `"target path is outside the allowed folders"`.
Why: the task writes the ending as `.pdf`, and the harness's path builder only produces lower-case `.pdf`.

D2: A target path containing `..` anywhere is refused, even inside a name (`"sorted/a..b.pdf"`), with
`"target path is outside the allowed folders"`. For the original file name only the exact names `.` and `..` are
refused, so `"a..b.pdf"` is a valid original name. Why: this is the literal reading of each rule, and the stricter
reading costs nothing for paths the path builder produces.

D3: Any symbolic link among the target's folders below the root (`sorted/`, `sorted/2026/`, ...) is refused with
`"target path is outside the allowed folders"`, even one that points to a folder inside the root. The check runs
before any folder is created, so a refused route creates nothing. The root directory itself may be reached through a
symbolic link (as with temporary folders on some systems). Why: the task says a target folder that is a symbolic link
is refused, and checking before creating folders keeps the guarantee that nothing is written outside the root.

D4: When the copy has been filed but `processed_originals/` has no free name (the name and `_2` to `_99` are all
taken), the result is `{ ok: false, error: "no free target name" }`; the filed copy stays where it was written and the
original stays in `incoming/`. When the target itself has no free name, nothing is written and the original is not
moved. Why: the router has no delete operation, so it cannot undo the copy, and the task applies the same `_2` rule
(and its error) to the archive step.

D5: If `incoming/<originalFileName>` cannot be inspected for any reason, the result is
`"original not found in incoming/"`. Any other file system error while creating folders, copying or moving (permission
denied, disk full, a regular file where a target folder should be) is not caught: the returned promise rejects with
that error. Why: the task names no result for these failures, and hiding them as a routing result would mislead the
caller.
