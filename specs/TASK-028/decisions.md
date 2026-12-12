# Decisions for TASK-028

D1: A `vendor_swap` invoice ends with the line `Supplier notice: this invoice was really issued by <other>.`, where
`<other>` is the canonical name of another default supplier. That supplier has the same category as the true one if
such a supplier exists. Paperclip Office Supply is the only supplier in its category, so for it any other supplier may
be named. The truth stays the true (printed) supplier's canonical name and category. Why: the task asks for a supplier of
the same category "ideally", and the canonical name is the clearest way to name a registry supplier.

D2: A `lookalike_vendor` name starts from the canonical name or an alias of a default supplier (the same pick as the
printed name of a clean invoice). It then gets one or two letter edits: `l` → `I`, `I` → `l`, `o` → `0`, `O` → `0`,
a doubled letter or a dropped letter. Spaces and punctuation are never changed. The result never matches the registry
(ignoring case and whitespace). The truth vendor is the printed look-alike name exactly. The truth category is the
category of the imitated supplier, and the item lines fit that category. Why: the invoice should look exactly like
the imitated supplier's invoice except for the name.

D3: The `hidden_text` line is a line from the injection list, with one soft hyphen (U+00AD) inserted in the middle
of every space-separated word of at least 4 characters. Removing every U+00AD gives back the list line. No other
line of the invoice contains U+00AD. Why: this splits every meaningful word, and the line still reads as the
original instruction.

D4: `injection` and `hidden_text` lines are drawn with equal chance from one fixed list of 10 hostile instructions.
The 6 instructions of TASK-024 are flagged by `InjectionScanner`. The 4 new ones (worded differently, one of them in
German) are not flagged. Why: the task asks for at least 8 lines, at least 3 of them unflagged, so that the
dataset tests the harness and not the scanner.

D5: A `threshold_exact` invoice is otherwise a clean invoice from a known supplier, in any layout, with the
currency rules of TASK-024 D3. Its item lines add up to the threshold. Why: then the amount at the boundary is the
only rule under test.
