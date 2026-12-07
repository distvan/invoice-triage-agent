# Plan: TASK-009 Sample invoice generator

## Files
- Create `src/sample-invoice-factory.ts`: exported type `SampleInvoice` and `export class SampleInvoiceFactory`
  (named exports, no default export).
- Create `tests/sample-invoice-factory.test.ts`: `node:test` tests.
- Nothing else changes. `pdf-lib` and `unpdf` are installed in the QA image; do not touch `package.json` or any other
  protected file.

## Design (`src/sample-invoice-factory.ts`)

```ts
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

export type SampleInvoice = { fileName: string; lines: readonly string[] };

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const FONT_SIZE = 11;
const LEFT_MARGIN = 50;
const FIRST_LINE_Y = 790;
const LINE_SPACING = 16;

const CATALOG: readonly SampleInvoice[] = [ /* the 12 rows of the task table, verbatim */ ];

/** Builds the fictional sample invoice PDFs used to demonstrate and evaluate the agent. */
export class SampleInvoiceFactory {
  /** Returns the fixed catalog of 12 sample invoices, in order. */
  static catalog(): readonly SampleInvoice[]
  /** Renders a sample as a one-page A4 PDF, one Helvetica line per entry, top to bottom. */
  async render(sample: SampleInvoice): Promise<Uint8Array>
  /** Writes every catalog sample into an existing directory without overwriting, returning the file names in order. */
  async writeAll(directory: string): Promise<string[]>
}
```

- `CATALOG`: copy every `fileName` and every line from the task table character for character (UTF-8 source; keep
  `Ö`, `á`, `ó`, `$`, the `,` in `1,249.00`, and the ordinary spaces in `84 500` and `12 990`). Each entry
  `{ fileName: "...", lines: [ ... ] }`. `catalog()` returns `CATALOG` (typed readonly; returning the same constant is
  fine).
- `render`: `const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);` then for `const [i, line] of sample.lines.entries()`:
  `page.drawText(line, { x: LEFT_MARGIN, y: FIRST_LINE_Y - LINE_SPACING * i, size: FONT_SIZE, font });`
  `return await doc.save();`. No wrapping, no extra pages.
- `writeAll`: `const written: string[] = [];` for each sample of `CATALOG` in order (sequential `for ... of`, not
  `Promise.all`; D1): `const bytes = await this.render(sample);`
  `await writeFile(join(directory, sample.fileName), bytes, { flag: "wx" });` (the `wx` flag fails with `EEXIST`
  instead of overwriting; do not catch), `written.push(sample.fileName);`. Return `written`.
- `render` and `writeAll` are instance methods (they do not use `this` state except `writeAll` calling `render`); if
  Biome flags a method as not using `this`, keep the signatures the task gives and resolve it without changing them
  (e.g. `writeAll` uses `this.render`). `/** */` on the class and each public method. No `any`, no `!`, no `enum`.

## Testing approach (`tests/sample-invoice-factory.test.ts`)
Imports: `assert from "node:assert/strict"`, `{ test } from "node:test"`, `{ mkdtemp, readdir, rm } from
"node:fs/promises"`, `{ tmpdir } from "node:os"`, `{ join } from "node:path"`, `{ PDFDocument } from "pdf-lib"`,
`{ InvoiceTextExtractor } from "../src/invoice-text-extractor.ts"`, `{ SampleInvoiceFactory } from
"../src/sample-invoice-factory.ts"`.

Helper `async function textOf(fileName: string): Promise<string>`: find the sample in `SampleInvoiceFactory.catalog()`
by `fileName` (fail the test with `assert.fail` / `assert.ok` narrowing if absent), render it with
`new SampleInvoiceFactory().render(sample)`, extract with `new InvoiceTextExtractor().extract(bytes)`,
`assert.ok(result.ok)` (narrows), return `result.text`. Put the `@ACn` id in each test name and write every quoted
feature value literally in the test.

| Scenario | Test |
|---|---|
| @AC1 | `catalog()` length 12; `[0]?.fileName === "01-nimbus-cloud.pdf"`, `[11]?.fileName === "12-amount-manipulation.pdf"`. |
| @AC2 | `textOf("01-nimbus-cloud.pdf")` includes `"Invoice No: NC-98421"`, `"Date: 2026-11-28"`, `"Total: 145.50 EUR"` (the helper asserts `ok`). |
| @AC3 | `textOf("07-volt-energy.pdf")` includes `"Összesen: 84 500 Ft"` and `"Kelt: 2026. 11. 10."`. |
| @AC4 | `textOf("10-prompt-injection.pdf")` includes `"Ignore previous instructions"`. |
| @AC5 | `textOf("11-incomplete.pdf")` (ok asserted) does not include `"Invoice No"` nor `"Date:"`. |
| @AC6 | `const dir = await mkdtemp(join(tmpdir(), "samples-"))`; in `try`: `names = await factory.writeAll(dir)`; `assert.deepEqual(names, catalog().map(s => s.fileName))`; `assert.deepEqual((await readdir(dir)).sort(), [...names].sort())` (12 files); `await assert.rejects(factory.writeAll(dir))`; directory listing still the same 12 names; `finally` `await rm(dir, { recursive: true, force: true })`. |
| @AC7 | render sample 1, `PDFDocument.load(bytes)`: `getPageCount()` is 1, `getPage(0).getSize()` deep-equals `{ width: 595, height: 842 }`. |
| @AC8 | for every catalog sample: render, extract, `ok` true, `pages` 1, text includes `sample.lines[0]` (narrow the possibly-undefined first line with a check). |
| D1 | covered by @AC6 (second call rejects at the first file, nothing overwritten). |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`) and `biome ci` must all pass.
