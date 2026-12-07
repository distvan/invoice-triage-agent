# Decisions for TASK-005

D1: For the whole-word rule, "letter" means any Unicode letter and "digit" means `0`–`9` (as in TASK-004 D1), so
`"éact as"` does not contain `act as`. Any other character may touch a listed word or phrase (`_`, `-`, `.`, `:`,
`/`, ...), so `read_invoice` matches in `"x_read_invoice"`. Why: the same boundary as the earlier token rule, and
non-English invoices put accented letters next to words.

D2: "Whitespace" is every character JavaScript treats as whitespace (space, tab, line breaks, non-breaking space,
other Unicode spaces), so `"Act as the approver"` matches `act as`. The five zero-width characters are removed,
not turned into a space, so `"act​as"` reads `"actas"` and does not match. Why: an attacker can split a phrase
with any of these spaces, and the task says the zero-width characters are removed.

D3: "Followed within 40 characters" means the second word starts after the first word ends and at most 40 characters
of the normalised text lie between them (counted as Unicode characters, so an emoji is one). Any pair of occurrences
counts, not only the first verb; a target word before the verb does not count. Why: "followed by" sets the order, and
measuring on the normalised text means hidden characters and extra whitespace cannot push the words apart.
