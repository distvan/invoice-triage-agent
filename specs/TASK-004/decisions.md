# Decisions for TASK-004

D1: For the invoice-number token rule, "letter" means any Unicode letter (so `"NC-98421é"` or `"ÖNC-98421"` does not
contain the token `NC-98421`) and "digit" means `0`–`9`. Any other character (`-`, `/`, `:`, `.`, space, line break)
may touch the token. Why: Hungarian and other non-English invoices put accented letters next to values, and they are
letters just as much as `A`–`Z`.

D2: A currency code (`EUR`, `USD`, `HUF`) or `Ft` counts as a "whole word" when no letter (any Unicode letter) comes
right before or after it; a digit may touch it, so `"145.50EUR"` and `"120000Ft"` match, while `"EUROPE"` and
`"Fts"` do not. The symbols `€` and `$` match anywhere, whatever is around them (so `"US$"` matches USD). Why: amounts
are often written directly against the currency code, and that must not hide a currency the invoice clearly states.

D3: A date form counts only when no digit `0`–`9` comes right before or after it, so `"15.11.2026"` does not match
the date `2026-11-05` and `"2026-11-280"` does not match `2026-11-28`; any other character may touch it
(`"Date:2026-11-28."` matches). Why: without this, the unpadded day `5` would be found inside the day `15` or `25`.

D4: Date forms are matched with exactly the spacing and punctuation shown in the task: one ordinary space where a form
has a space (no tab, line break, double space or non-breaking space), the comma directly after the day in
`"November 28, 2026"`, full English month names only (`"Nov 28, 2026"` does not match). The month is always written
with two digits in the numeric forms, and only the day may drop its leading zero, only in the four forms the task
names (`"2026. 11. 5."` does not match `2026-11-05`). Why: the task lists exactly these forms and says any other form
does not match.

D5: Reading numbers in the text: a number is a longest run of digits whose groups are joined by exactly one separator
(`,` `.` space or non-breaking space); two separators in a row (`", "`), a line break or any other character ends it.
Group sizes are not checked (`"1 2 3"` is 123). When the last `,` or `.` of the run is the decimal separator, the
number ends after its decimal digits and the rest of the run is read as a new number (`"145.50 2026"` gives 145.5 and
2026). Digits are read wherever they are, also inside other values (`"NC-98421"` contains 98421), and a run like
`"28.11.2026"` is the single number 28112026, so it does not match the amount 28.11. A number joined to the amount by
a space is one number with it: `"Qty 2 145.50"` reads 2145.5, so the amount 145.5 is not found there. Signs are not
part of a number (`"-145.50"` matches 145.5). Why: this applies the task's reading rule to the whole run, and it
leaves only cases where the value is reported as not found (manual review), never a false match of a date as an amount.

D6: In the amount message the amount has two decimals, a `.` decimal point and no thousands separator
(`"amount 1234.50 not found in the invoice text"`); in the other messages the invoice number, date and currency are
shown exactly as in the decision. Why: the message must name the value the agent reported, in one unambiguous form.
