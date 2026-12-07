# Decisions for TASK-009

D1: `writeAll` writes the files one after the other in catalog order and stops at the first error: files written
before the failure stay in the directory, later ones are not written, and the error rejects the call (on a repeated
call the first file already exists, so nothing is written). Why: the task asks only that no file is overwritten and
the error is thrown, and stopping at once is the plainest way to do both.
