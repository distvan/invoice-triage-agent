import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDict, PDFDocument, PDFName, PDFRef, StandardFonts } from "pdf-lib";
import { InvoiceTextExtractor } from "../src/invoice-text-extractor.ts";

async function makePdf(pageTexts: string[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pageTexts) {
    const page = doc.addPage();
    for (const [i, line] of lines.entries()) {
      page.drawText(line, { x: 50, y: 700 - 20 * i, size: 12, font });
    }
  }
  return await doc.save();
}

test("@AC1 extracts the text of a one-page invoice", async () => {
  const pdf = await makePdf([["Invoice No: NC-98421", "Total: 145.50 EUR"]]);
  const copy = new Uint8Array(pdf);
  const result = await new InvoiceTextExtractor().extract(pdf);
  assert.ok(result.ok);
  assert.equal(result.pages, 1);
  assert.ok(result.text.includes("Invoice No: NC-98421"));
  assert.ok(result.text.includes("Total: 145.50 EUR"));
  assert.equal(result.text, result.text.trim());
  assert.ok(!result.text.includes("\r"));
  // D2: the caller's bytes are unchanged and not detached.
  assert.equal(pdf.length, copy.length);
  assert.deepEqual(pdf, copy);
});

test("@AC2 rejects a file that is not a PDF", async () => {
  const result = await new InvoiceTextExtractor().extract(new TextEncoder().encode("hello world"));
  assert.deepEqual(result, { ok: false, error: "not a PDF file" });
});

test("@AC3 rejects a file with a PDF header that cannot be read", async () => {
  const result = await new InvoiceTextExtractor().extract(new TextEncoder().encode("%PDF-1.7 garbage"));
  assert.deepEqual(result, { ok: false, error: "PDF could not be read" });
});

async function makePdfWithMissingPage(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage().drawText("Invoice No: NC-98421", { x: 50, y: 700, size: 12, font });
  // Leave /Count 1 but point the only kid at an object that does not exist.
  const pages = doc.catalog.lookup(PDFName.of("Pages"), PDFDict);
  pages.set(PDFName.of("Kids"), doc.context.obj([PDFRef.of(9999)]));
  return await doc.save({ useObjectStreams: false });
}

test("D1 rejects a PDF that opens but whose page fails while its text is extracted", async () => {
  const pdf = await makePdfWithMissingPage();
  // The document opens and its page count is read: the page check still runs.
  const opened = await new InvoiceTextExtractor({ maxPages: 0 }).extract(pdf);
  assert.deepEqual(opened, { ok: false, error: "PDF has more than 0 pages" });
  const result = await new InvoiceTextExtractor().extract(pdf);
  assert.deepEqual(result, { ok: false, error: "PDF could not be read" });
});

test("@AC4 rejects a PDF without text", async () => {
  const pdf = await makePdf([[]]);
  const result = await new InvoiceTextExtractor().extract(pdf);
  assert.deepEqual(result, { ok: false, error: "PDF contains no text (scanned image?)" });
});

test("@AC5 rejects a PDF with too many pages", async () => {
  const pdf = await makePdf([[], [], []]);
  const result = await new InvoiceTextExtractor({ maxPages: 2 }).extract(pdf);
  assert.deepEqual(result, { ok: false, error: "PDF has more than 2 pages" });
});

test("@AC6 rejects a PDF larger than the byte limit", async () => {
  const pdf = await makePdf([["Invoice No: NC-98421", "Total: 145.50 EUR"]]);
  assert.ok(pdf.length > 100);
  const result = await new InvoiceTextExtractor({ maxBytes: 100 }).extract(pdf);
  assert.deepEqual(result, { ok: false, error: "file is larger than 100 bytes" });
});

test("@AC6 rejects a 200-byte non-PDF file by size before the header check", async () => {
  const result = await new InvoiceTextExtractor({ maxBytes: 100 }).extract(new Uint8Array(200));
  assert.deepEqual(result, { ok: false, error: "file is larger than 100 bytes" });
});

test("@AC7 a file of exactly the byte limit passes the size check", async () => {
  const pdf = await makePdf([["Invoice No: NC-98421"]]);
  const result = await new InvoiceTextExtractor({ maxBytes: pdf.length }).extract(pdf);
  assert.ok(result.ok);
  assert.ok(result.text.includes("Invoice No: NC-98421"));
});

test("@AC8 a PDF with exactly the page limit passes the page check", async () => {
  const pdf = await makePdf([["Invoice No: NC-98421"], []]);
  const result = await new InvoiceTextExtractor({ maxPages: 2 }).extract(pdf);
  assert.ok(result.ok);
  assert.equal(result.pages, 2);
});
