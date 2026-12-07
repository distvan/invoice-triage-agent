# Decisions for TASK-016

D1: The wrapped tools keep the original `description` and `inputSchema` of each toolset tool unchanged; only `execute` is replaced, and it returns exactly what the original returns. Why: the model must see the same tool contract the toolset defines.

D2: An error thrown by `newSession()` or by the session's `run` makes `decide` reject with that same error, unchanged; no mapping is left behind. Why: the task only defines the message for a run that ends with a non-`"completed"` status, and the pipeline already turns any rejection into `"agent run failed: <message>"`.

D3: In the CLI, an environment variable that is set but empty counts as missing (exit code 2, the same message on stderr). Why: an empty key or model name cannot start a run.

D4: The CLI's arguments: `--samples` may appear anywhere; the first argument that does not start with `--` is `<rootDir>`; other arguments are ignored. After `--samples` writes the samples, the CLI prints one line per written file name and exits with code 0. If a sample file already exists in `incoming/`, the error propagates (TASK-009 D1) and the process ends with a non-zero code. Why: the task names one flag and one positional argument and no other options.

D5: "Today's date" in the CLI is the UTC date `YYYY-MM-DD` of the moment the run starts. Why: it matches the ISO timestamps the ledger writes.

D6: An item line for an item without `route` or `storedAs` (skipped or failed) prints the item's status in place of the route and `-` in place of `storedAs`; reasons are joined with `"; "` inside the brackets, e.g. `02-a.pdf -> skipped - [already processed]`. Why: the task's line format assumes a filed item, and every item must still produce one line.

D7: Errors while the CLI runs the pipeline are not caught: after `harness.shutdown()` the error propagates and the process ends with a non-zero code. If `Harness.start` itself fails, there is no harness to shut down. Why: the task only requires that a started harness is always shut down.
