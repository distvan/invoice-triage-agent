# Plan for TASK-012: Audit ledger

## Files
- Create `src/audit-ledger.ts`: exported type `LedgerEntry`, exported class `AuditLedger`.
- Create `tests/audit-ledger.test.ts`.
No other file changes. Only Node built-ins (`node:fs/promises`, `node:path`).

## `src/audit-ledger.ts`
```ts
import { access, appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/** One processed invoice as recorded in the audit ledger. */
export type LedgerEntry = {
  processedAt: string; originalFile: string; storedAs: string; route: string;
  vendor: string; invoiceNumber: string; date: string; amount: number | null; currency: string;
  category: string; reasons: readonly string[]; llmReasoning: string;
};

/** Appends processed invoices to invoice_ledger.csv and audit.jsonl in one directory. */
export class AuditLedger {
  readonly #directory: string;
  /** Creates a ledger writing into the given directory (created on the first append if missing). */
  constructor(directory: string) { this.#directory = directory; }
  /** Appends one CSV row (with the header if the CSV is new) and one JSONL line. */
  async append(entry: LedgerEntry): Promise<void>;
  static #cell(value: string): string;   // protect, then quote
}
```
- `static readonly #HEADER` = the exact header string from the task.
- File names: `invoice_ledger.csv`, `audit.jsonl` (constants), joined with `join(this.#directory, ...)`.
- `append` steps:
  1. `await mkdir(this.#directory, { recursive: true })`.
  2. Decide whether the CSV exists: `access(csvPath)` in try/catch; on an error whose `code === "ENOENT"` it is new;
     any other error rethrows (narrow `unknown` like `ProcessedRegistry.open`).
  3. Build the 12 raw values in header order: `processedAt, originalFile, storedAs, route, vendor, invoiceNumber,
     date, amount === null ? "" : amount.toFixed(2), currency, category, reasons.join("; "), llmReasoning`.
  4. `row = values.map(AuditLedger.#cell).join(",") + "\n"`; text = (new ? header + "\n" : "") + row.
  5. `await appendFile(csvPath, text, "utf8")` (one call: header and first row together).
  6. `await appendFile(jsonlPath, JSON.stringify(entry) + "\n", "utf8")`.
- `#cell(value)`:
  - if `/^[=+\-@\t\r]/.test(value)` → `value = "'" + value`;
  - if `/[",\r\n]/.test(value)` → `'"' + value.replaceAll('"', '""') + '"'`; else value as is.
- No BOM (Node's `"utf8"` writes none). No error catching besides the ENOENT check. Use template literals where Biome
  prefers them (`useTemplate`).

## Testing approach (`tests/audit-ledger.test.ts`)
Helpers: `withDir` (fresh `mkdtemp(join(tmpdir(), "audit-ledger-"))` per test, removed in `finally`, as in
`tests/processed-registry.test.ts`); a `NIMBUS: LedgerEntry` constant with the AC1 values; `entry(overrides)` spreading
over `NIMBUS`; `lines(text)` = `text.split("\n")` with the trailing empty string dropped (and asserting the file ends
with `\n`); a small RFC 4180 parser `parseCsv(text): string[][]` in the test (handles quoted cells, `""`, commas and
line breaks inside quotes) used to read cells by column index.

Write expected values containing quotes verbatim in template literals, e.g. ``assert.equal(rawVendorCell,
`"'=HYPERLINK(""http://x"")"`)``, so every quoted value of `acceptance.feature` occurs literally in the test file.
To check a raw cell (before unquoting) for AC3/AC8, compare against the raw second line / a substring of the file
text (e.g. assert the raw row contains `,"'=HYPERLINK(""http://x"")",` at the vendor position), and also check the
parsed cell.

| Scenario | Test |
|---|---|
| @AC1 | "AC1: first append writes header and the exact row": file content equals header + `\n` + expected row + `\n`; exactly two lines; first bytes are not a BOM (`text.charCodeAt(0) !== 0xfeff`). |
| @AC2 | "AC2: second append adds a row, no second header": three lines, header count 1. |
| @AC3 | "AC3: formula vendor is prefixed and quoted": raw row contains `"'=HYPERLINK(""http://x"")"`; parsed vendor cell `'=HYPERLINK("http://x")`. |
| @AC4 | "AC4: reasons joined, null amount empty": parsed reasons cell `unknown vendor; amount above approval threshold (500 EUR)`, amount cell `""`. |
| @AC5 | "AC5: reasoning with comma and line break round-trips": reasoning `"Cloud usage, see line 2\nStorage"`; raw text contains it in quotes; `parseCsv` gives 2 records, data record length 12, cell 11 equals the reasoning. |
| @AC6 | "AC6: audit.jsonl one line per append": two appends (second with other values); 2 lines; `assert.deepEqual(JSON.parse(line0), firstEntry)`; second line deep-equals second entry. |
| @AC7 | "AC7: each trigger character is prefixed" — loop over `=1+1`, `+36 1`, `-Acme`, `@SUM(A1)`: parsed vendor cell is `'` + value (each value in a fresh dir or in rows of one dir). |
| @AC8 | "AC8: tab and carriage return are prefixed": vendor `"\tAcme"` → raw cell `'\tAcme` (unquoted); category `"\rAcme"` → raw `"'\rAcme"` (quoted); parsed cells match. |
| @AC9 | "AC9: negative amount": amount `-12.5` → parsed amount cell `'-12.50`. |
| @AC10 | "AC10: missing directory is created": ledger at `join(dir, "ledger", "nested")`; after append both files exist. |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`: parser and line arrays are indexed with checks or
`assert.ok` narrowing, no `!`), `biome ci`.
