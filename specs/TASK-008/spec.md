# Spec: TASK-008 PDF text extraction

## Context
The harness reads an incoming invoice PDF and hands only its extracted text to the agent, so the cross-check
(TASK-004) and the injection scanner (TASK-005) work on exactly the text the model saw. Only text-based PDFs are
supported; a scanned image has no text and is rejected.

## User stories
- As the harness, I want the text of a PDF invoice as one string, so I can give the agent text instead of a file.
- As the operator, I want oversized, non-PDF, unreadable, too long and text-less files rejected with a clear message,
  so they go to manual review instead of reaching the model.

## Behaviour
`InvoiceTextExtractor` (in `src/invoice-text-extractor.ts`, with the exported type `ExtractionResult`):
- `constructor(limits?: { maxBytes?: number; maxPages?: number })`: defaults `maxBytes` 1048576, `maxPages` 5. A limit
  that is left out (or `undefined`) takes its default.
- `async extract(bytes: Uint8Array): Promise<ExtractionResult>` runs these checks in order and returns the first error:
  1. `bytes.length > maxBytes` → `"file is larger than <maxBytes> bytes"` (exactly `maxBytes` bytes is allowed);
  2. the first five bytes are not `%PDF-` (a shorter input counts as not starting with it) → `"not a PDF file"`;
  3. `unpdf` fails to read the document → `"PDF could not be read"` (see decisions.md D1);
  4. page count `> maxPages` → `"PDF has more than <maxPages> pages"` (exactly `maxPages` is allowed);
  5. the extracted text is empty after `trim()` → `"PDF contains no text (scanned image?)"`.
- Success: `{ ok: true, text, pages }`, where `text` is the extracted text (pages merged) with `\r\n` and then `\r`
  replaced by `\n`, then trimmed; `pages` is the page count.
- The limits in messages are written as JavaScript writes the number (`String(n)`), as in TASK-006 D1.
- `extract` never throws (every error is a result) and leaves the caller's bytes intact (see decisions.md D2).

## Acceptance criteria
See `acceptance.feature` (@AC1–@AC8).

## Edge cases
- A file larger than `maxBytes` is rejected for its size even when it is not a PDF (@AC6).
- A file of exactly `maxBytes` bytes passes the size check (@AC7).
- A PDF with exactly `maxPages` pages passes the page check (@AC8).

## Out of scope
Encrypted PDFs, OCR, layout or table reconstruction, the exact spacing of the extracted text, invalid limit values.
