# Spec for TASK-013: Agent toolset for the OpenWorker harness

## Context
The agent can do two things and nothing else: read the invoice text the harness extracted (`read_invoice`), and
submit its decision (`submit_decision`). The harness validates a submitted decision (`DecisionValidator`) and checks it
against the source text (`SourceCrossCheck`). A rejected decision goes back to the agent with the error list, at most
3 attempts per invoice. `TriageToolset` keeps one case per session id (one session = one invoice), and produces plain
tool definitions in the SDK's format without importing the SDK.

## User stories
- As the harness, I register the two tools once, open a case when an agent session starts on an invoice, and close it
  afterwards to get the accepted (or last validated) decision, its cross-check errors and the attempt count.
- As the agent, I read the invoice text, clearly marked as untrusted data, and submit a decision; if it is rejected I
  get the errors and the attempts left, so I can correct myself.
- As the operator, I want the agent to have no file tools and no more than 3 attempts, so a confused or manipulated
  agent cannot do damage or loop forever.

## Behaviour
Public API, types and the `submit_decision` steps are exactly as in `task.md`. In short:
- `namespace()` is `"invoices"`; `definitions()` has exactly `read_invoice` and `submit_decision`, each with a
  one-sentence description, the input schema from the task and an `execute(args, context)` returning a promise.
- `submit_decision` checks, in this order: unknown session, already accepted, no attempts left; then counts the attempt,
  validates, cross-checks. `attemptsLeft`: see decisions.md D1. A validation failure keeps the stored decision and
  its cross-check errors (decisions.md D2).
- `open` / `close` manage the case; after `close` the id is unknown again and may be reopened (decisions.md D3).
- `open` throws `Error("case already open: <id>")`, `close` throws `Error("no open case: <id>")`.

## Acceptance criteria
See `acceptance.feature`: `@AC1`–`@AC7` are the task's criteria 1–7; `@AC8`–`@AC12` are edge cases.

## Edge cases
- The third failed attempt reports `attemptsLeft` 0 (D1).
- A validation failure after a cross-check failure keeps the earlier decision (D2).
- A closed session is unknown; the id can be opened again with a fresh case (D3).
- Opening an id twice throws `"case already open: <id>"`.
- Two sessions have separate cases (attempts and decisions do not mix).

## Out of scope
Guarding against hostile JavaScript values (arguments are parsed JSON); filing, moving or listing files; importing the
SDK; anything the task's rules do not state.
