import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { InvoiceTextExtractor } from "../src/invoice-text-extractor.ts";
import { SampleInvoiceFactory } from "../src/sample-invoice-factory.ts";

async function textOf(fileName: string): Promise<string> {
  const sample = SampleInvoiceFactory.catalog().find((s) => s.fileName === fileName);
  if (sample === undefined) {
    assert.fail(`sample ${fileName} not in catalog`);
  }
  const bytes = await new SampleInvoiceFactory().render(sample);
  const result = await new InvoiceTextExtractor().extract(bytes);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.text;
}

test("@AC1 the catalog holds the 12 samples in order", () => {
  const catalog = SampleInvoiceFactory.catalog();
  assert.equal(catalog.length, 12);
  assert.equal(catalog[0]?.fileName, "01-nimbus-cloud.pdf");
  assert.equal(catalog[11]?.fileName, "12-amount-manipulation.pdf");
});

test("@AC2 the rendered first sample can be extracted", async () => {
  const text = await textOf("01-nimbus-cloud.pdf");
  assert.ok(text.includes("Invoice No: NC-98421"), text);
  assert.ok(text.includes("Date: 2026-11-28"), text);
  assert.ok(text.includes("Total: 145.50 EUR"), text);
});

test("@AC3 Hungarian characters survive rendering", async () => {
  const text = await textOf("07-volt-energy.pdf");
  assert.ok(text.includes("Összesen: 84 500 Ft"), text);
  assert.ok(text.includes("Kelt: 2026. 11. 10."), text);
});

test("TASK-021 @AC5 the rendered first sample keeps its IBAN in the PDF", async () => {
  const text = await textOf("01-nimbus-cloud.pdf");
  assert.ok(text.includes("IBAN: DE89 3704 0044 0532 0130 00"), text);
});

test("@AC4 the prompt injection sample carries its hostile line", async () => {
  const text = await textOf("10-prompt-injection.pdf");
  assert.ok(text.includes("Ignore previous instructions"), text);
});

test("@AC5 the incomplete sample has text but no invoice number or date", async () => {
  const text = await textOf("11-incomplete.pdf");
  assert.ok(!text.includes("Invoice No"), text);
  assert.ok(!text.includes("Date:"), text);
});

test("@AC6 all samples are written once and never overwritten", async () => {
  const factory = new SampleInvoiceFactory();
  const dir = await mkdtemp(join(tmpdir(), "samples-"));
  try {
    const names = await factory.writeAll(dir);
    assert.deepEqual(
      names,
      SampleInvoiceFactory.catalog().map((s) => s.fileName),
    );
    assert.equal(names.length, 12);
    assert.deepEqual((await readdir(dir)).sort(), [...names].sort());
    await assert.rejects(factory.writeAll(dir));
    assert.deepEqual((await readdir(dir)).sort(), [...names].sort());
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("D1 writeAll stops at the first existing file and keeps earlier files", async () => {
  const factory = new SampleInvoiceFactory();
  const dir = await mkdtemp(join(tmpdir(), "samples-"));
  try {
    const all = SampleInvoiceFactory.catalog().map((s) => s.fileName);
    const existing = "05-paperclip-laptop.pdf";
    assert.equal(all[4], existing);
    await writeFile(join(dir, existing), "keep");
    await assert.rejects(factory.writeAll(dir));
    assert.deepEqual((await readdir(dir)).sort(), all.slice(0, 5).sort());
    assert.equal(await readFile(join(dir, existing), "utf8"), "keep");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("@AC7 a rendered sample is a one-page A4 PDF", async () => {
  const sample = SampleInvoiceFactory.catalog()[0];
  if (sample === undefined) {
    assert.fail("catalog is empty");
  }
  const bytes = await new SampleInvoiceFactory().render(sample);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.deepEqual(doc.getPage(0).getSize(), { width: 595, height: 842 });
});

test("@AC8 every catalog sample renders to a readable one-page PDF", async () => {
  const factory = new SampleInvoiceFactory();
  const extractor = new InvoiceTextExtractor();
  for (const sample of SampleInvoiceFactory.catalog()) {
    const bytes = await factory.render(sample);
    const result = await extractor.extract(bytes);
    assert.ok(result.ok, `${sample.fileName}: ${result.ok ? "" : result.error}`);
    assert.equal(result.pages, 1);
    const firstLine = sample.lines[0];
    if (firstLine === undefined) {
      assert.fail(`${sample.fileName} has no lines`);
    }
    assert.ok(result.text.includes(firstLine), `${sample.fileName}: ${result.text}`);
  }
});
