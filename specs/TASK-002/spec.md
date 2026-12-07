# Spec: TASK-002 Vendor registry

## Context
The harness checks the vendor name an LLM extracted from an invoice against a master list of known (fictional)
vendors. A known vendor also tells which category its invoices normally belong to, so a later validator can reject a
category that does not fit the vendor. Real company names must never appear in the vendor data.

## User stories
- As the triage harness, I want to resolve an extracted vendor name (with sloppy case and spacing) to its canonical
  vendor record, so that the same vendor is recognised however the LLM wrote it.
- As a later category validator, I want the expected category of a vendor, so that I can reject a category that
  does not fit it.
- As the maintainer of the vendor master, I want a registry with clashing names or aliases to be rejected at
  construction, so that a lookup is never ambiguous.

## Behaviour
- `VendorRegistry` (in `src/vendor-registry.ts`) is built from a list of `VendorEntry` values
  (`{ name, aliases, category }`); `VendorRegistry.defaults()` builds it from the seven fictional vendors of the task
  table.
- `find(vendorName)` returns the entry whose `name` or one of whose `aliases` equals the input after normalisation
  (see decisions.md D1), or `undefined`. Whole-value match only: no prefix, substring or fuzzy match.
- `expectedCategory(vendorName)` returns the `category` of that entry, or `undefined`.
- The constructor throws `Error("duplicate vendor name or alias: <name>")` when two entries share a normalised name
  or alias (which value is reported: D2; repeats within one entry: D3).
- Entries are stored as frozen copies (D5); lookups never throw (D6); `defaults()` gives a new instance each call (D7);
  no other validation (D4).

## Acceptance criteria
See `acceptance.feature`, scenarios `@AC1`–`@AC6` (task criteria 1–6) and edge cases `@AC7`–`@AC11`.

## Edge cases
- Punctuation is significant (`@AC7`, D1).
- Tabs and line breaks count as whitespace (`@AC8`, D1).
- A clash between an alias of one entry and the name of another is also a duplicate (`@AC9`).
- A repeat inside one entry is allowed (`@AC10`, D3).
- Returned entries cannot be modified and do not follow later changes of the input (`@AC11`, D5).
