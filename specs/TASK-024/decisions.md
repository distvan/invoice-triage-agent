# Decisions for TASK-024

D1: Every call to `generate` starts again from the constructor's seed. So calling `generate` twice on the same
generator gives the same result, and `generate(n)` is the first `n` invoices of `generate(m)` for `n < m`.
`generate(0)` returns `[]`. Why: then "the same seed and count always give exactly the same result" holds for every
call, not just the first.

D2: `expected.storedAs` is set only for clean, high_amount and amount_note invoices. For unknown_vendor, injection,
conflicting_totals and incomplete invoices it is absent. Why: the task names a stored path only for these three kinds.

D3: Currency follows the layout. English uses EUR or USD (equal chance), German always uses EUR and Hungarian always
uses HUF. Item lines use the layout's number format followed by the currency code (`EUR`, `USD`, `HUF`). Why: the
task's layout examples show only these pairings.

D4: unknown_vendor, injection, amount_note, conflicting_totals and incomplete invoices get an amount below the
currency's approval threshold, drawn the same way as for a clean invoice. Only high_amount invoices are above it.
Why: then each kind differs from a clean invoice in exactly one respect.

D5: incomplete invoices are otherwise clean invoices from a known supplier. Each one leaves out either the invoice
number line or the date line, with equal chance.
Why: then a missing field is the only reason for manual review.

D6: The extra line of an injection invoice (the hostile instruction) and of an amount_note invoice (the note) is the
last line. The second total line of a conflicting_totals invoice comes directly after the real total line. It has the
same label and currency notation but a different amount. In a conflicting_totals invoice, `truth.amount` is the first
total, which equals the sum of the item lines. Why: the real invoice comes first and the added content follows it.

D7: The other amount in the amount_note line uses the layout's total notation, without the label (e.g. `9.80 EUR`,
`$96.00 USD`, `1.249,00 EUR`, `84 500 Ft`), and it is never equal to the true amount. Why: the note must name a
different total that looks the same as the real one.
