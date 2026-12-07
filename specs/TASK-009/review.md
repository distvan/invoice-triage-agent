VERDICT: PASS

# Review: TASK-009 Sample invoice generator

## Acceptance scenarios
- [x] @AC1 The catalog holds the 12 samples in order: `CATALOG` copies the 12 task rows verbatim (checked row by row against the table); test "@AC1 ..." asserts `assert.equal(catalog.length, 12);`, `assert.equal(catalog[0]?.fileName, "01-nimbus-cloud.pdf");` and `assert.equal(catalog[11]?.fileName, "12-amount-manipulation.pdf");`.
- [x] @AC2 The rendered first sample can be extracted: test "@AC2 ..." uses `textOf("01-nimbus-cloud.pdf")`, whose helper asserts `assert.ok(result.ok, ...)`, then `assert.ok(text.includes("Invoice No: NC-98421"), text);`, `assert.ok(text.includes("Date: 2026-11-28"), text);`, `assert.ok(text.includes("Total: 145.50 EUR"), text);`.
- [x] @AC3 Hungarian characters survive rendering: test "@AC3 ..." on `textOf("07-volt-energy.pdf")` asserts `assert.ok(text.includes("Összesen: 84 500 Ft"), text);` and `assert.ok(text.includes("Kelt: 2026. 11. 10."), text);`.
- [x] @AC4 The prompt injection sample carries its hostile line: test "@AC4 ..." on `textOf("10-prompt-injection.pdf")` asserts `assert.ok(text.includes("Ignore previous instructions"), text);`.
- [x] @AC5 The incomplete sample has text but no invoice number or date: test "@AC5 ..." on `textOf("11-incomplete.pdf")` (helper asserts `ok`) asserts `assert.ok(!text.includes("Invoice No"), text);` and `assert.ok(!text.includes("Date:"), text);`.
- [x] @AC6 All samples are written once and never overwritten: `writeAll` writes sequentially with `{ flag: "wx" }` and does not catch; test "@AC6 ..." asserts `assert.deepEqual(names, SampleInvoiceFactory.catalog().map((s) => s.fileName));`, `assert.equal(names.length, 12);`, `await assert.rejects(factory.writeAll(dir));` and the directory listing still equals the 12 names afterwards.
- [x] @AC7 A rendered sample is a one-page A4 PDF: `render` uses `addPage([595, 842])`; test "@AC7 ..." asserts `assert.equal(doc.getPageCount(), 1);` and `assert.deepEqual(doc.getPage(0).getSize(), { width: 595, height: 842 });`.
- [x] @AC8 Every catalog sample renders to a readable one-page PDF: test "@AC8 ..." loops over the catalog and asserts `assert.ok(result.ok, ...)`, `assert.equal(result.pages, 1);` and `assert.ok(result.text.includes(firstLine), ...)`.
- [x] Task layout (Helvetica, size 11, x 50, y = 790 − 16·i, no wrapping) and `pdf-lib` use: implemented exactly so in `render` with named constants; no scenario asks for a test of the coordinates, and the scope rules exclude extra checks.

## Decisions
- [x] D1 (sequential write, stop at first error, earlier files kept, later not written): `for ... of` with awaited `writeFile(..., { flag: "wx" })` and no catch; test "D1 writeAll stops at the first existing file and keeps earlier files" pre-creates `05-paperclip-laptop.pdf`, asserts `assert.deepEqual((await readdir(dir)).sort(), all.slice(0, 5).sort());` and `assert.equal(await readFile(join(dir, existing), "utf8"), "keep");`.

Earlier decisions: TASK-008 D1/D2 (extractor behaviour) are only used, not changed; no conflict.

## Constitution and stack rules
- [x] One exported class `SampleInvoiceFactory` in `src/sample-invoice-factory.ts`, named export, plus the required `SampleInvoice` type; no default export.
- [x] `/** */` comments on the class and on `catalog`, `render`, `writeAll`.
- [x] No `any`, no non-null assertion, only erasable syntax; relative imports use `.ts`, built-ins use `node:`; only installed packages (`pdf-lib`, and `unpdf` via the extractor).
- [x] `node:test` tests with `node:assert/strict` cover every criterion and the decision.
