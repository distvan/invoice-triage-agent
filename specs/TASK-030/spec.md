# TASK-030: The supplier name must appear in the invoice text

## Context
In an evaluation run, two models changed the printed look-alike supplier `otepad Labs` to the known supplier
`Notepad Labs`. The harness accepted the result because nothing checked that the supplier name is in the invoice.
`SourceCrossCheck` gets a vendor rule. `TriageToolset` already passes the validated decision (with `vendor`) to
`check`, so the rule covers every agent decision.

## User stories
- As the operator, I want a decision rejected when its supplier name is not in the invoice text, so that no invoice is
  filed automatically under a supplier that does not appear on it.
- As a maintainer, I want existing callers of `SourceCrossCheck` (with no vendor, no registry) to behave exactly as
  before.

## Behaviour
- `CrossCheckInput` gets an optional `vendor?: string`. Without it, `check` behaves exactly as before.
- With `vendor`, the vendor rule runs first, before invoice number, date, amount and currency. The supplier is found
  when the text contains one of these candidates as a whole token:
  - the given name;
  - if the registry finds the name (`VendorRegistry.find`), that entry's canonical name or any of its aliases.
- Whole token means:
  - the match is not preceded or followed by a letter or a digit;
  - letter case is ignored;
  - any run of whitespace, in the name or in the text, counts as one space.
- If no candidate is found, the first message is `"vendor <value> not found in the invoice text"`, where `<value>` is
  the `vendor` exactly as given.
- `new SourceCrossCheck(vendors?)`: the registry used for the alias lookup. It defaults to `VendorRegistry.defaults()`.
- `check` still never throws and does not modify its inputs.

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC6 are the task's criteria, @AC7–@AC8 are edge cases the task's rules state).

## Edge cases
- A name that occurs only inside a longer token (e.g. `XNotepad Labs`) is not found (@AC8).
- A registry passed to the constructor is used instead of the defaults (@AC7).
- Out of scope (stated by the task): the rule checks presence, not position. A supplier name that occurs only in an
  injected sentence still counts as found.

## Decisions
None beyond the task (see `decisions.md`).
