# Decisions for TASK-008

D1: Any failure of `unpdf` while reading the document, whether it happens when opening it or later when extracting its
text, gives `{ ok: false, error: "PDF could not be read" }`. Why: the method must never throw, and both cases mean the
same thing to the caller: the PDF could not be read.

D2: `extract` does not change or detach the caller's `Uint8Array`: the same bytes can be used again afterwards (for
example, to move or archive the file). Why: the harness still needs the original file after extracting its text, and
the PDF library may otherwise take over the buffer it is given.
