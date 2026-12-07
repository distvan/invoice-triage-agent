# TASK-012: Audit ledger (CSV + JSONL)

## Context
After each processed invoice the harness records why the invoice ended up where it is: one row in
`invoice_ledger.csv` (people, spreadsheets) and one JSON line in `audit.jsonl` (machines). Invoice text is untrusted,
so CSV cells are protected against spreadsheet formula injection.

## User stories
- As an accountant, I open `invoice_ledger.csv` in a spreadsheet and see one row per processed invoice, with the
  route, the reasons and the LLM's explanation, without any cell being executed as a formula.
- As a developer, I read `audit.jsonl` line by line and get back exactly the entry the harness appended.

## Public API
`src/audit-ledger.ts` exports the type `LedgerEntry` (exactly as in the task) and the class `AuditLedger`:
- `constructor(directory: string)`: the folder holding both files; it is created (recursively) on the first append
  if it is missing.
- `async append(entry: LedgerEntry): Promise<void>`: appends one CSV row (preceded by the header line when
  `invoice_ledger.csv` does not exist yet) and one JSONL line.

## Behaviour
CSV (`invoice_ledger.csv`):
1. Header, written only when the file does not exist yet:
   `processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning`
2. Row: the 12 fields in header order. `amount` with two decimals (`145.50`), empty when `null`. `reasons` joined
   with `"; "` (empty array gives an empty cell).
3. Each cell: first formula protection (a cell starting with `=`, `+`, `-`, `@`, tab or `\r` gets a leading `'`),
   then RFC 4180 quoting when the cell contains `,`, `"`, `\r` or `\n` (inner `"` doubled, cell wrapped in `"`).
4. Lines end with `\n`; UTF-8, no BOM.

JSONL (`audit.jsonl`): one line per append, `JSON.stringify(entry)` + `\n`, no formula protection.

Both files are only appended to (`fs.appendFile`), never rewritten.

## Acceptance criteria
See `acceptance.feature` (`@AC1`–`@AC6` from the task, `@AC7`–`@AC10` edge cases that follow from the task's rules).

## Edge cases
- Every formula-trigger character, including tab and carriage return (`@AC7`, `@AC8`).
- A negative amount is formatted first (`-12.50`) and then protected like any other cell, giving `'-12.50` (`@AC9`).
- A missing directory is created on the first append (`@AC10`).

## Out of scope
Concurrent writers (one process writes at a time), validation of the entry's values (they come from the harness),
error handling: file-system errors are not caught (the task says behaviour it does not state needs no code path).

Decisions: see `decisions.md` (none).
