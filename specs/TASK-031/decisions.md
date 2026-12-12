# Decisions for TASK-031

D1: A category value counts as `missing` when there is none: the first submission is not an object, or it has no
`category`, or its `category` is `undefined`/`null`. The same applies to the final decision when there is no decision.
Any other value that is neither the truth category nor an escalation counts as `wrong`, including `""` and values that
are not strings. Only entries with a non-null truth count in `categoryBreakdown`, as in the accuracy. Why: this is how
TASK-026 D3 defines "present", and an escalation can only be recognised against a truth.

D2: `format` puts the category table directly after the field accuracy table and before the error-fate table, with a
blank line between the blocks. Its rows are `| First submission | <correct> | <escalated> | <wrong> | <missing> |` and
`| Final decision | ... |`, in that order, with plain counts under a separator `|---|---|---|---|---|`. Why: the task
fixes only the header, and the counts belong next to the accuracy table they explain.
