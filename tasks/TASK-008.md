# TASK-008: PDF text extraction

## Description
The agent never opens files itself: the harness reads an incoming invoice PDF, extracts its text and hands only that
text to the agent. Extracting the text in the harness (instead of sending the raw PDF to the model) makes the
deterministic checks possible: the cross-check and the injection scanner work on exactly the text the model saw.
Only text-based PDFs are supported; a scanned image has no text and is rejected.

An `InvoiceTextExtractor` class in `src/invoice-text-extractor.ts`, and this exported type in the same file:

```ts
export type ExtractionResult = { ok: true; text: string; pages: number } | { ok: false; error: string };
```

It uses the `unpdf` package (installed in the environment): `getDocumentProxy(bytes)` and
`extractText(pdf, { mergePages: true })`.

- `constructor(limits?: { maxBytes?: number; maxPages?: number })` – defaults: `maxBytes` 1048576, `maxPages` 5.
- `async extract(bytes: Uint8Array): Promise<ExtractionResult>` – checks, in this order, and returns the first error:
  1. more than `maxBytes` bytes: `"file is larger than <maxBytes> bytes"`;
  2. the bytes do not start with `%PDF-`: `"not a PDF file"`;
  3. `unpdf` cannot open the document (it throws): `"PDF could not be read"`;
  4. more than `maxPages` pages: `"PDF has more than <maxPages> pages"`;
  5. the extracted text is empty after trimming: `"PDF contains no text (scanned image?)"`.
  On success `text` is the extracted text with `\r\n` and `\r` turned into `\n` and trimmed, and `pages` the page count.
  The method never throws.

Tests create their PDFs in memory with the `pdf-lib` package (installed in the environment): `PDFDocument.create()`,
`addPage()`, `embedFont(StandardFonts.Helvetica)`, `page.drawText(...)`, `save()`.

## Scope
The input is the content of one file the harness read from the incoming folder. Encrypted or password-protected PDFs,
OCR of scanned images, layout or table reconstruction, and the exact spacing of the extracted text are out of scope:
a test checks that given strings occur in `text`, not the exact text. Behaviour these rules do not state needs no extra
decision, code path or test.

## Acceptance Criteria
1. A one-page PDF on which `"Invoice No: NC-98421"` and `"Total: 145.50 EUR"` are drawn gives `ok` `true`, `pages` `1`, and a `text` that contains both strings.
2. The bytes of the string `"hello world"` give `{ ok: false, error: "not a PDF file" }`.
3. The bytes `"%PDF-1.7 garbage"` give `{ ok: false, error: "PDF could not be read" }`.
4. A PDF with one empty page (no text drawn) gives `{ ok: false, error: "PDF contains no text (scanned image?)" }`.
5. With `new InvoiceTextExtractor({ maxPages: 2 })`, a three-page PDF gives `{ ok: false, error: "PDF has more than 2 pages" }`.
6. With `new InvoiceTextExtractor({ maxBytes: 100 })`, any PDF larger than 100 bytes gives `{ ok: false, error: "file is larger than 100 bytes" }`, checked before the PDF header.
