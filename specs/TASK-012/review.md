VERDICT: PASS

# Review of TASK-012: Audit ledger (CSV + JSONL)

Files reviewed: `src/audit-ledger.ts`, `tests/audit-ledger.test.ts`, against `task.md`, `spec.md`, `acceptance.feature`,
`plan.md`, `tasks.md`, `decisions.md` and the constitution.

## Acceptance scenarios
- [x] @AC1 First append writes the header and one row: `AC1: first append writes header and the exact row` builds the task's exact entry (`NIMBUS`) and asserts `assert.equal(text, \`${HEADER}\n${expectedRow}\n\`);` where `expectedRow` is the exact row from the task, plus `assert.equal(all.length, 2);` and the literal header in `assert.equal(all[0], "processed_at,...,llm_reasoning")`. The code writes the header only when the file is new (ENOENT) and formats `145.5` with `toFixed(2)` → `145.50`.
- [x] @AC2 A second append adds a row but no second header: `AC2: second append adds a row, no second header` asserts `assert.equal(all.length, 3);` and `assert.equal(all.filter((line) => line === HEADER).length, 1);`.
- [x] @AC3 A formula in the vendor is neutralised and quoted: `AC3: formula vendor is prefixed and quoted` appends vendor `'=HYPERLINK("http://x")'` and asserts `assert.ok(raw.includes(\`,auto,"'=HYPERLINK(""http://x"")",NC-98421,\`));`, which is the expected cell at the vendor position. I worked it out from the rules too: prefix `'`, then quote because of `"`, doubling the inner quotes.
- [x] @AC4 Reasons are joined and a null amount is empty: `AC4: reasons joined, null amount empty` uses the exact reasons and `amount: null` and asserts `assert.equal(row[10], "unknown vendor; amount above approval threshold (500 EUR)");` and `assert.equal(row[7], "");`.
- [x] @AC5 A reasoning with a comma and a line break is quoted: `AC5: reasoning with comma and line break round-trips` uses `"Cloud usage, see line 2\nStorage"` and asserts `assert.ok(text.endsWith(\`,"Cloud usage, see line 2\nStorage"\n\`));`, then `assert.equal(row.length, 12);` and `assert.equal(row[11], reasoning);` on the parsed CSV (`dataRow` also checks there are exactly 2 records).
- [x] @AC6 audit.jsonl gets one line per append with the exact entry: `AC6: audit.jsonl one line per append` asserts `assert.equal(all.length, 2);` and `assert.deepEqual(JSON.parse(first), NIMBUS);` (and the same for the second entry).
- [x] @AC7 Every formula trigger character is prefixed with an apostrophe: `AC7: each trigger character is prefixed` loops over all four example rows (`["=1+1", "'=1+1"]`, `["+36 1", "'+36 1"]`, `["-Acme", "'-Acme"]`, `["@SUM(A1)", "'@SUM(A1)"]`) and asserts `assert.ok(raw.includes(\`,auto,${cell},NC-98421,\`));` and `assert.equal(row[4], cell);`.
- [x] @AC8 A cell starting with a tab or a carriage return is prefixed with an apostrophe: `AC8: tab and carriage return are prefixed` asserts `assert.ok(text.includes(",auto,'\tAcme,NC-98421,"));` (apostrophe, tab, `Acme`, not quoted) and `assert.ok(text.includes(\`,EUR,"'\rAcme",,\`));` (prefixed, then quoted because of `\r`).
- [x] @AC9 A negative amount is formatted and then protected: `AC9: negative amount` appends `amount: -12.5` and asserts `assert.equal(row[7], "'-12.50");`. The code formats with `toFixed(2)` before `#cell` protects it.
- [x] @AC10 A missing ledger directory is created on the first append: `AC10: missing directory is created` uses the missing `join(dir, "ledger", "nested")` and asserts `assert.ok(await exists(join(nested, "invoice_ledger.csv")));` and the same for `audit.jsonl`. The code calls `mkdir(..., { recursive: true })`.

## Task criteria that no scenario covers
- [x] Lines end with `\n`, UTF-8 without BOM: AC1 checks the whole file text ends in `\n` and `assert.notEqual(text.charCodeAt(0), 0xfeff);`. The code writes with `"utf8"`, which adds no BOM.
- [x] Only appended (`fs.appendFile`), nothing rewritten: both files are written only through `appendFile`, with the header and first row in a single call. There is no `writeFile` or rewrite anywhere.
- [x] JSONL has no formula protection: the code writes `JSON.stringify(entry)` as it is. The AC6 deep-equal would still pass for a formula-like value, and the code has no protection path for JSONL.
- [x] Public API: `LedgerEntry` has exactly the fields and types from the task. `AuditLedger` is a named export in `src/audit-ledger.ts`, with `constructor(directory)` and `async append(entry): Promise<void>`.

## Constitution and stack rules
- [x] The exported class, constructor and `append` have `/** */` comments, and so does the type.
- [x] No `any`, no `!`, no `enum` or parameter properties. A private `#directory` field is assigned in the constructor. The `unknown` error is narrowed before reading `.code`.
- [x] Only Node built-ins are imported (`node:fs/promises`, `node:path`), and the test imports with the `.ts` extension.
- [x] There are `node:test` tests for the class, covering every scenario.

## Decisions
- `decisions.md` states "None", so there are no `Dn:` items to check. No earlier decision (TASK-001–TASK-010) is about the audit ledger, and nothing here contradicts them.
