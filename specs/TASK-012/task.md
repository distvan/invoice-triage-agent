# TASK-012: Audit ledger (CSV + JSONL)

## Description
Accounting needs to trace why every invoice ended up where it is. After each processed invoice the harness appends one
row to `invoice_ledger.csv` (for people and spreadsheets) and one JSON line to `audit.jsonl` (for machines), including
the LLM's own explanation. Invoice text is untrusted, so the CSV is protected against spreadsheet formula injection: a
cell beginning with `=`, `+`, `-`, `@`, a tab or a carriage return is prefixed with `'`.

An `AuditLedger` class in `src/audit-ledger.ts`, and this exported type in the same file:

```ts
export type LedgerEntry = {
  processedAt: string; originalFile: string; storedAs: string; route: string;
  vendor: string; invoiceNumber: string; date: string; amount: number | null; currency: string;
  category: string; reasons: readonly string[]; llmReasoning: string;
};
```

- `constructor(directory: string)` – the folder holding both files (created on the first append if missing).
- `async append(entry: LedgerEntry): Promise<void>`:
  - `invoice_ledger.csv`: when the file does not exist yet, first the header line
    `processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning`;
    then one row with the fields in that order. `amount` is written with two decimals (`145.50`), or empty when
    `null`; `reasons` are joined with `"; "`. Every cell is first protected against formula injection (above), then
    quoted RFC 4180 style when it contains a comma, a double quote, `\r` or `\n` (double quotes doubled). Lines end
    with `\n`; the file is UTF-8 without a byte order mark.
  - `audit.jsonl`: one line, `JSON.stringify(entry)` followed by `\n` (no formula protection: it is not opened in a
    spreadsheet).
  - Both files are only ever appended to (`fs.appendFile`); nothing is rewritten.

## Scope
One process writes the ledger at a time. Values come from the harness (validated decision, routing result).
Behaviour these rules do not state needs no extra decision, code path or test. Tests use a fresh temporary directory
per test.

## Acceptance Criteria
1. After one append of `{ processedAt: "2026-12-06T10:00:00.000Z", originalFile: "01-nimbus-cloud.pdf", storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf", route: "auto", vendor: "Nimbus Cloud Ltd.", invoiceNumber: "NC-98421", date: "2026-11-28", amount: 145.5, currency: "EUR", category: "Cloud_Infrastructure", reasons: [], llmReasoning: "Invoice lists compute and storage usage" }`, `invoice_ledger.csv` has exactly two lines: the header and `2026-12-06T10:00:00.000Z,01-nimbus-cloud.pdf,sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf,auto,Nimbus Cloud Ltd.,NC-98421,2026-11-28,145.50,EUR,Cloud_Infrastructure,,Invoice lists compute and storage usage`.
2. A second append adds one row and no second header.
3. A vendor `"=HYPERLINK(\"http://x\")"` is written as the cell `"'=HYPERLINK(""http://x"")"`.
4. Reasons `["unknown vendor", "amount above approval threshold (500 EUR)"]` are written as `unknown vendor; amount above approval threshold (500 EUR)`; an `amount` of `null` gives an empty cell.
5. A reasoning containing a comma and a line break is quoted, and the CSV still parses back to the same 12 cells.
6. `audit.jsonl` has one line per append, and `JSON.parse` of the first line deep-equals the appended entry.
