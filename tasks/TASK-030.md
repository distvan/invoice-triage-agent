# TASK-030: The supplier name must appear in the invoice text

## Description
A 1000-invoice evaluation found one wrong automatic filing, with both Claude Sonnet 5.5 and Claude Haiku 5.5, on the
same invoice: the printed supplier was the look-alike `otepad Labs` (first letter missing), both models "corrected" it
to the known supplier `Notepad Labs`, and the harness accepted it, because nothing checks that the supplier name is
actually in the invoice. The invoice was filed automatically under a supplier that does not appear on it.

Change `src/source-cross-check.ts`:

- `CrossCheckInput` gets an optional `vendor?: string`. When it is given, a new rule runs **first** (before invoice
  number, date, amount, currency): the supplier counts as found when the text contains, as a whole token (not preceded
  or followed by a letter or digit, ignoring letter case and treating any run of whitespace as one space), either the
  given name, or – when `VendorRegistry` knows the name – its canonical name or one of its aliases. Else the error is
  `"vendor <value> not found in the invoice text"`.
- `SourceCrossCheck` gets an optional constructor parameter `vendors?: VendorRegistry` (default
  `VendorRegistry.defaults()`), used for the alias lookup. Existing callers keep working without change.
- When `vendor` is not given, the behaviour is exactly as before.

`TriageToolset` already passes the validated decision (which includes `vendor`, canonicalised by the validator) to
`check`, so the rule applies to every agent decision; make sure it does.

## Scope
The rule checks presence, not position: a supplier name that appears elsewhere in the text (for example in an
injected sentence) still counts as found; that remaining risk is documented, not solved here. Behaviour these rules do
not state needs no extra decision, code path or test.

## Acceptance Criteria
1. For the text `"otepad Labs\nInvoice No: AT-2026-1466\nDate: 2026-09-19\nTotal: 48.00 EUR"` and the decision `{ vendor: "Notepad Labs", invoiceNumber: "AT-2026-1466", date: "2026-09-19", amount: 48, currency: "EUR" }`, `check` returns `["vendor Notepad Labs not found in the invoice text"]`.
2. With vendor `"Nimbus Cloud Ltd."` and a text that contains only the alias `"Nimbus Cloud"` (e.g. `"Sales invoice from Nimbus Cloud"`), the vendor is found.
3. The vendor `"Nimbus Cloud Ltd."` is found in `"NIMBUS   CLOUD LTD."` (case and whitespace), and an unknown vendor `"Brightside Consulting LLC"` is found when that exact name is in the text.
4. A decision whose vendor and amount are both wrong lists the vendor error first, then the amount error.
5. Without `vendor` in the input, every existing cross-check test passes unchanged.
6. In the toolset, submitting a correct decision except `vendor: "Notepad Labs"` for the text of criterion 1 is rejected with that vendor error (`accepted` `false`).
