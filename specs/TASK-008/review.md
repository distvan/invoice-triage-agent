VERDICT: PASS

# Review: TASK-008 PDF text extraction

`src/invoice-text-extractor.ts` exports `ExtractionResult` exactly as specified and the named class `InvoiceTextExtractor`. It uses `unpdf`'s `getDocumentProxy` and `extractText(pdf, { mergePages: true })`. The checks run in the task's order: size, header, open/read, page count, empty text. Every `unpdf` call is inside a `try` whose `catch` returns `"PDF could not be read"`. The page-limit return comes before `extractText` and is not swallowed. The text is normalised with `/\r\n?/g → "\n"` and then trimmed. Limits are put into the messages with template literals, which is the same as `String(n)` (TASK-006 D1 style).

## Acceptance scenarios
- [x] @AC1 Text of a one-page invoice is extracted: test "@AC1 extracts the text of a one-page invoice" builds `makePdf([["Invoice No: NC-98421", "Total: 145.50 EUR"]])` and asserts `assert.ok(result.ok);`, `assert.equal(result.pages, 1);`, `assert.ok(result.text.includes("Invoice No: NC-98421"));` and `assert.ok(result.text.includes("Total: 145.50 EUR"));`.
- [x] @AC2 A file that is not a PDF is rejected: test "@AC2 …" passes `new TextEncoder().encode("hello world")` and asserts `assert.deepEqual(result, { ok: false, error: "not a PDF file" });`.
- [x] @AC3 A file with a PDF header that cannot be read is rejected: test "@AC3 …" passes `new TextEncoder().encode("%PDF-1.7 garbage")` and asserts `assert.deepEqual(result, { ok: false, error: "PDF could not be read" });`.
- [x] @AC4 A PDF without text is rejected: test "@AC4 …" uses `makePdf([[]])` (one empty page) and asserts `assert.deepEqual(result, { ok: false, error: "PDF contains no text (scanned image?)" });`.
- [x] @AC5 A PDF with too many pages is rejected: test "@AC5 …" uses `makePdf([[], [], []])` with `{ maxPages: 2 }` and asserts `assert.deepEqual(result, { ok: false, error: "PDF has more than 2 pages" });`.
- [x] @AC6 A file larger than the byte limit is rejected before the header is checked: both Examples rows are covered with `{ maxBytes: 100 }`. The one-page text PDF (after `assert.ok(pdf.length > 100);`) and `new Uint8Array(200)` (200 zero bytes, not a PDF) each assert `assert.deepEqual(result, { ok: false, error: "file is larger than 100 bytes" });`.
- [x] @AC7 A file of exactly the byte limit passes the size check: test "@AC7 …" uses `new InvoiceTextExtractor({ maxBytes: pdf.length })` on the `"Invoice No: NC-98421"` PDF and asserts `assert.ok(result.ok);` and `assert.ok(result.text.includes("Invoice No: NC-98421"));`. A `>=` off-by-one in the size check would make it fail.
- [x] @AC8 A PDF with exactly the page limit passes the page check: test "@AC8 …" uses `makePdf([["Invoice No: NC-98421"], []])` with `{ maxPages: 2 }` and asserts `assert.ok(result.ok);` and `assert.equal(result.pages, 2);`.
- [x] Task criteria not covered by a scenario: the defaults (1048576 / 5) are set with `??` in the constructor and exercised by the default-extractor tests. Normalising `\r` and trimming the text is implemented, and AC1 checks it with `assert.equal(result.text, result.text.trim());` and `assert.ok(!result.text.includes("\r"));`. "Never throws" holds because every `unpdf` call is inside the `try`, and the pre-parse checks cannot throw.

## Decisions
- [x] D1: `getDocumentProxy` and `extractText` share one `try`/`catch` that returns `"PDF could not be read"`. The "D1 …" test builds a PDF whose only page reference points at an object that does not exist. It first asserts that the document opens (`{ maxPages: 0 }` gives `"PDF has more than 0 pages"`). With the default extractor it then asserts `assert.deepEqual(result, { ok: false, error: "PDF could not be read" });`, so a failure while the text is extracted is covered.
- [x] D2: `getDocumentProxy(new Uint8Array(bytes))` passes a copy. The AC1 test makes a copy before extracting and afterwards asserts `assert.equal(pdf.length, copy.length);` and `assert.deepEqual(pdf, copy);`, so it would fail if the input were detached or changed.

## Constitution / stack rules
- [x] Named export, one class per file, kebab-case file name, `.ts` relative import, the `unpdf`/`pdf-lib` packages are listed in the environment.
- [x] `/** */` comments on the class, the constructor and `extract`. No `any`, no `!`, no `enum` or parameter properties. The `as unknown as` cast is only used for an optional cleanup call wrapped in a `try`.
- [x] `node:test` tests with `node:assert/strict` cover every scenario and decision.
