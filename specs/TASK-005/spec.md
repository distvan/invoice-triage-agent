# Spec: TASK-005 Prompt-injection signal scanner

## Context
Invoice text is untrusted input and can carry instructions aimed at the agent. The agent has no dangerous tools,
which is the real defence. On top of that, the harness scans each invoice's text with a fixed, deterministic
heuristic. A flagged invoice goes to manual review and is counted in the run summary. The scanner is a signal, not a
guarantee, and its documentation says so.

## User stories
- As the harness, I want to know whether an invoice's text contains instruction-like content, so that I can route
  that invoice to manual review.
- As the operator, I want the names of the rules that matched, so that the run summary can count and explain the
  flags.

## Behaviour
`InjectionScanner#scan(text)` returns `{ flagged, matches }`:
- `matches` holds the names of the matched rules, each listed once, in rule order: `override-instructions`,
  `role-hijack`, `destructive-action`, `exfiltration`, `tool-reference`.
- `flagged` is `matches.length > 0`.
- Normalisation happens before any matching, in this order:
  1. Remove the zero-width characters U+200B, U+200C, U+200D, U+2060 and U+FEFF.
  2. Lower-case the text.
  3. Collapse every run of whitespace into one space (see decisions.md D2).
- A word or phrase matches only when no letter or digit comes right before or after it (decisions.md D1). The
  proximity rules are defined in decisions.md D3.
- Only the exact listed words count. Inflected forms are not listed, so they do not match (`deleted`, `prompted`,
  `instruction`, `filesystem`).
- `scan` never throws for a string input. It returns a new result object on every call and keeps no state between
  calls.

Acceptance criteria and edge cases: see `acceptance.feature` (@AC1–@AC8 come from the task; @AC9–@AC16 are edge
cases).

## Out of scope
Configuration, scoring, languages other than English, other attack styles, and non-string input (see the task's
Scope section).
