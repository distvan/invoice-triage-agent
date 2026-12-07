# Plan: TASK-008 PDF text extraction

## Files
- Create `src/invoice-text-extractor.ts`: exported type `ExtractionResult` and `export class InvoiceTextExtractor`
  (named exports, no default export).
- Create `tests/invoice-text-extractor.test.ts`: `node:test` unit tests.
- Nothing else changes (existing `src/` files untouched; configuration files are protected). `unpdf` and `pdf-lib` are
  installed in the QA image; do not touch `package.json`.

## Design (`src/invoice-text-extractor.ts`)

```ts
import { extractText, getDocumentProxy } from "unpdf";

export type ExtractionResult = { ok: true; text: string; pages: number } | { ok: false; error: string };

/** Extracts the text of a text-based invoice PDF, rejecting files that are too large, not PDFs, unreadable, too long or text-less. */
export class InvoiceTextExtractor {
  readonly #maxBytes: number;
  readonly #maxPages: number;
  /** Creates an extractor with the given limits (defaults: 1048576 bytes, 5 pages). */
  constructor(limits?: { maxBytes?: number; maxPages?: number })
  /** Returns the PDF's normalised text and page count, or the first failed check as an error; never throws. */
  async extract(bytes: Uint8Array): Promise<ExtractionResult>
}
```

- Module constants: `DEFAULT_MAX_BYTES = 1048576`, `DEFAULT_MAX_PAGES = 5`, `PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]`
  (`%PDF-`).
- Constructor: `this.#maxBytes = limits?.maxBytes ?? DEFAULT_MAX_BYTES;` same for pages (no parameter properties).

### `extract(bytes)`
1. `if (bytes.length > this.#maxBytes) return { ok: false, error: \`file is larger than ${this.#maxBytes} bytes\` };`
2. Header: `bytes.length < 5` or any `bytes[i] !== PDF_HEADER[i]` for i in 0..4 → `"not a PDF file"`
   (with `noUncheckedIndexedAccess`, compare the possibly-`undefined` values directly; no `!`).
3. In one `try` (D1):
   `const pdf = await getDocumentProxy(new Uint8Array(bytes));` — pass a copy so pdf.js cannot detach the caller's
   buffer (D2). `const pages = pdf.numPages;`
   `if (pages > this.#maxPages)` → return `\`PDF has more than ${this.#maxPages} pages\``.
   `const { text } = await extractText(pdf, { mergePages: true });`
   `catch` (no binding needed: `catch {`) → return `{ ok: false, error: "PDF could not be read" }`.
   Keep the page-limit return inside the `try` or compute it after; either way the page check must come before
   `extractText` is called and its message must not be swallowed into "could not be read".
   Optionally call `await pdf.destroy()` in a `finally`-safe way (wrap so it can never throw out of `extract`).
4. `const normalized = text.replace(/\r\n?/g, "\n").trim();`
   `if (normalized === "")` → `"PDF contains no text (scanned image?)"`.
5. `return { ok: true, text: normalized, pages };`
- `/** */` on the class, constructor and `extract`. No `any`, no `!`. If the merged `text` is typed `string`, use it as
  is; if tsc reports another type, narrow with `typeof text === "string"`.

## Testing approach (`tests/invoice-text-extractor.test.ts`)
Imports: `import assert from "node:assert/strict"`, `import { test } from "node:test"`,
`import { PDFDocument, StandardFonts } from "pdf-lib"`,
`import { InvoiceTextExtractor } from "../src/invoice-text-extractor.ts"`.
Helper `async function makePdf(pageTexts: string[][]): Promise<Uint8Array>`: `PDFDocument.create()`, embed Helvetica,
for each page `addPage()` and `drawText(line, { x: 50, y: 700 - 20 * i, size: 12, font })` for each line; return
`await doc.save()`. Bytes of a string: `new TextEncoder().encode("...")`. Compare error results with
`assert.deepEqual(result, { ok: false, error: "..." })`; text with `assert.ok(result.ok)` narrowing then
`assert.ok(result.text.includes("..."))`. Put the `@ACn` id in each test name; write quoted feature values literally.

| Scenario | Test |
|---|---|
| @AC1 | `makePdf([["Invoice No: NC-98421", "Total: 145.50 EUR"]])`, default extractor → `ok` true, `pages` 1, text includes both strings; also `text === text.trim()` and contains no `"\r"`. |
| @AC2 | bytes of `"hello world"` → `{ ok: false, error: "not a PDF file" }`. |
| @AC3 | bytes of `"%PDF-1.7 garbage"` → `{ ok: false, error: "PDF could not be read" }`. |
| @AC4 | `makePdf([[]])` → `{ ok: false, error: "PDF contains no text (scanned image?)" }`. |
| @AC5 | `new InvoiceTextExtractor({ maxPages: 2 })`, `makePdf([[], [], []])` → `{ ok: false, error: "PDF has more than 2 pages" }`. |
| @AC6 | `new InvoiceTextExtractor({ maxBytes: 100 })`: the AC1 PDF (assert length > 100) and `new Uint8Array(200)` (not a PDF) → both `{ ok: false, error: "file is larger than 100 bytes" }`. |
| @AC7 | PDF of `[["Invoice No: NC-98421"]]`; `new InvoiceTextExtractor({ maxBytes: pdf.length })` → `ok` true, text includes `"Invoice No: NC-98421"`. |
| @AC8 | `{ maxPages: 2 }`, `makePdf([["Invoice No: NC-98421"], []])` → `ok` true, `pages` 2. |
| D2 | in the AC1 test, copy the bytes before extracting and `assert.deepEqual` them with the input afterwards (length unchanged, not detached). |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`) and `biome ci` must all pass.
