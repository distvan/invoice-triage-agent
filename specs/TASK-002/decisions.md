# Decisions for TASK-002

D1: Name matching folds case with plain lower-casing, trims, and collapses every run of whitespace (spaces, tabs,
line breaks) into one space; nothing else is ignored, so punctuation counts (`"Nimbus Cloud Ltd"` without the dot
finds nothing). Why: the task lists exactly case and whitespace as the ignored differences.

D2: When the constructor finds a duplicate, the error names the later of the two clashing names or aliases, exactly as
written in its entry (not normalised). Entries are checked in list order, each entry's `name` before its `aliases`.
Why: AC5 reports the second value, `"notepad  labs"`, with its double space kept.

D3: A name or alias repeated inside the same entry (e.g. name `"Chatterbox"` with alias `"chatterbox"`) is not an
error. Why: the task only rejects values shared by two entries, and the repeat cannot make a lookup ambiguous.

D4: The constructor does no other validation: an empty list is accepted (every lookup then returns `undefined`), and
names, aliases and categories are not checked for emptiness or against the allowed categories of `CategoryPolicy`.
Why: the task names only the duplicate check, and the category fit is left to a later validator.

D5: The registry keeps its own frozen copy of every entry: changing the caller's input objects or arrays after
construction does not affect lookups, and `find` returns a frozen entry (its `aliases` array is frozen too), so
modifying it throws a `TypeError`. Why: same reasoning as TASK-001 D1, master data must not be changed by a caller.

D6: `find` and `expectedCategory` never throw for any string input; an empty or whitespace-only name returns
`undefined` (unless an entry's name normalises to the empty string, see D4). Why: untrusted LLM output must not
crash the harness (as TASK-001 D3).

D7: Each call to `VendorRegistry.defaults()` returns a new registry instance with the same seven vendors. Why: the
registry is immutable (D5), so instances are interchangeable and no shared singleton is needed.
