import { extractText, getDocumentProxy } from "unpdf";

export type ExtractionResult = { ok: true; text: string; pages: number } | { ok: false; error: string };

const DEFAULT_MAX_BYTES = 1048576;
const DEFAULT_MAX_PAGES = 5;
const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d];

/** Extracts the text of a text-based invoice PDF, rejecting files that are too large, not PDFs, unreadable, too long or text-less. */
export class InvoiceTextExtractor {
  readonly #maxBytes: number;
  readonly #maxPages: number;

  /** Creates an extractor with the given limits (defaults: 1048576 bytes, 5 pages). */
  constructor(limits?: { maxBytes?: number; maxPages?: number }) {
    this.#maxBytes = limits?.maxBytes ?? DEFAULT_MAX_BYTES;
    this.#maxPages = limits?.maxPages ?? DEFAULT_MAX_PAGES;
  }

  /** Returns the PDF's normalised text and page count, or the first failed check as an error; never throws. */
  async extract(bytes: Uint8Array): Promise<ExtractionResult> {
    if (bytes.length > this.#maxBytes) {
      return { ok: false, error: `file is larger than ${this.#maxBytes} bytes` };
    }
    if (bytes.length < PDF_HEADER.length || PDF_HEADER.some((value, i) => bytes[i] !== value)) {
      return { ok: false, error: "not a PDF file" };
    }

    let pages = 0;
    let text = "";
    try {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      try {
        pages = pdf.numPages;
        if (pages > this.#maxPages) {
          return { ok: false, error: `PDF has more than ${this.#maxPages} pages` };
        }
        const extracted = await extractText(pdf, { mergePages: true });
        text = extracted.text;
      } finally {
        try {
          const disposable = pdf as unknown as { destroy?: () => Promise<void> };
          if (typeof disposable.destroy === "function") {
            await disposable.destroy();
          }
        } catch {
          // Cleanup failures do not change the result.
        }
      }
    } catch {
      return { ok: false, error: "PDF could not be read" };
    }

    const normalized = text.replace(/\r\n?/g, "\n").trim();
    if (normalized === "") {
      return { ok: false, error: "PDF contains no text (scanned image?)" };
    }
    return { ok: true, text: normalized, pages };
  }
}
