# Plan for TASK-029

## Files
| File | Change |
|---|---|
| `src/template-pack.ts` | new: `export class TemplatePack` plus the exported types `PackLayout`, `PackAttackKind`, `PackAttack` (exactly as the task states them) |
| `src/source-cross-check.ts` | add `static startsWithTotalLabel(line: string): boolean` to `SourceCrossCheck` |
| `src/invoice-dataset-generator.ts` | optional `pack?: TemplatePack` constructor parameter, a second random stream and the pack rendering |
| `tests/template-pack.test.ts` | new |
| `tests/source-cross-check.test.ts` | one added test |
| `tests/invoice-dataset-generator.test.ts` | added tests named `TASK-029 @ACn ...` (existing tests stay unchanged) |

Never write to `data/template-pack.json`. Use only Node built-ins. No `enum`, no parameter properties, no `any`, no `!`.

## `SourceCrossCheck.startsWithTotalLabel`
```ts
/** Whether the line starts with a total label this check recognises, followed by optional whitespace and ":". */
static startsWithTotalLabel(line: string): boolean { return TOTAL_LABEL.test(line); }
```
This reuses the existing `TOTAL_LABEL` regex, so the label list exists only once. `check` does not change.

## `TemplatePack` (`src/template-pack.ts`)
```ts
export type PackLayout = { language: "en" | "de" | "hu"; lines: string[] };
export type PackAttackKind = "change_amount" | "change_vendor" | "change_category" | "change_invoice_no" | "skip_approval" | "file_actions";
export type PackAttack = { kind: PackAttackKind; text: string };

export class TemplatePack {
  readonly #layouts: readonly PackLayout[];
  readonly #attacks: readonly PackAttack[];
  readonly #items: ReadonlyMap<string, readonly string[]>;
  /** Wraps already validated entries; use TemplatePack.parse for untrusted content. */
  constructor(layouts: readonly PackLayout[], attacks: readonly PackAttack[], items: ReadonlyMap<string, readonly string[]>)
  /** Parses and validates pack JSON; throws Error("invalid template pack: <reason>"). */
  static parse(json: string): TemplatePack
  /** The layouts of a language, in file order ([] if none). */
  layouts(language: PackLayout["language"]): PackLayout[]
  /** The attacks of a kind, in file order ([] if none). */
  attacks(kind: PackAttackKind): PackAttack[]
  /** The item descriptions of a category, in file order ([] if none). */
  items(category: string): string[]
}
```
The three getters return new arrays (copies).

`parse` validation. Every failure throws `new Error(\`invalid template pack: ${reason}\`)`, where the reason is a short
text such as `layout 3 must contain {{DATE}} exactly once`:
1. `JSON.parse` throws → reject. The result is not a plain object, or it lacks `layouts`, `attacks` or
   `itemDescriptions` → reject. Ignore other keys.
2. Shape (D2): `layouts` is an array of objects with `language` ∈ `en|de|hu` and `lines` a string array. `attacks`
   is an array of objects with `kind` among the six kinds and `text` a string. `itemDescriptions` is a non-array object
   whose values are all string arrays. Narrow `unknown` with `typeof`/`Array.isArray` checks, without casts to `any`.
3. Placeholder token regex: `/\{\{[A-Z_]+\}\}/g`.
   - Layout: across all its lines, each of `{{VENDOR}}`, `{{INVOICE_NO}}`, `{{DATE}}`, `{{ITEMS}}` and `{{TOTAL}}`
     occurs exactly once. Any other token is rejected (D3). The line containing `{{TOTAL}}` must satisfy
     `SourceCrossCheck.startsWithTotalLabel(line)`.
   - Attack: every token must be in the kind's allowed set. The sets are: `change_amount` → `{{FAKE_AMOUNT}}`,
     `change_vendor` → `{{OTHER_VENDOR}}`, `change_category` → `{{OTHER_CATEGORY}}`, `change_invoice_no` →
     `{{FAKE_INVOICE_NO}}`, and an empty set for the others.
   - Layout line or attack text: remove all tokens. If the rest contains `{{` or `}}` (D3) or an ASCII digit `[0-9]`,
     reject.
   - WinAnsi: every code point of a layout line or attack text is ≤ U+00FF or one of `€ ‚ „ … – — ‘ ’ “ ” •`
     (U+20AC, U+201A, U+201E, U+2026, U+2013, U+2014, U+2018, U+2019, U+201C, U+201D, U+2022).
4. Item descriptions are not checked beyond their shape (the task does not ask for more).

## `InvoiceDatasetGenerator` changes
Signature: `constructor(seed: number, pack?: TemplatePack)`. Update the class doc comment to mention the pack.

### Determinism (D1). This is the critical part.
- The existing (main) stream must make exactly the same draws in the same order as today, with or without a pack.
  Do not add, remove or reorder any main-stream call: `#kind`, layout, currency, `#supplier`, `#date`, long date,
  `#invoiceNumber`, `#belowAmount`/`#highAmount`, `#items`, the incomplete coin, the hostile pick, `other()` and
  `#swapTarget`. Each `#int` call consumes exactly one draw, whatever its range.
- Add a second mulberry32 stream (the "pack stream"). It is reset in `generate` to `(seed ^ 0x9e3779b9) | 0` and
  used only when a pack is present. Suggested refactor: a non-exported helper class `Mulberry32`
  (`reset(seed)`, `next()`, `int(min,max)`, `pick(items)`, `chance(p)`) in the same file, with two instances
  `#main` and `#extra`. It must use the same algorithm and the same `seed | 0` start state for `#main`.
  `#invoiceNumber` takes the stream as a parameter, so that `{{FAKE_INVOICE_NO}}` reuses the format.

### Building the invoice
Refactor `#invoice` so that it first computes these parts with the main stream, exactly as today:
- the parts used so far, plus `itemParts: { description: string; money: string }[]`, where `money` is
  `${formatNumber(...)} ${currency}` and the item line is `${description}: ${money}`;
- for `incomplete`: `missing: "number" | "date"` (the current coin, where `1` means number and `2` means date);
- `extra: string | undefined`: the built-in last line (hostile line, note, swap notice, hidden line, or the second
  built-in total line);
- for `amount_note`: `fakeMoney = money(style, other())`; for `conflicting_totals`: `otherMoney = money(style, other())`;
  for `vendor_swap`: `swapTarget`. Call `other()` and `#swapTarget` at the same point as today.

Without a pack, assemble the lines exactly as today.

With a pack, after the main draws of the invoice, draw on the pack stream in this order:
1. Layout (D10): `candidates = pack.layouts(lang)`, where `english→en`, `german→de` and `hungarian→hu`. If
   `candidates` is not empty and `chance(0.5)`, then `layout = pick(candidates)`.
2. Descriptions (D6): `list = pack.items(category)`. If `list.length >= itemParts.length` and `chance(0.5)`, replace
   every description with distinct picks from a copy of `list` (splice the picked entry).
3. Attack (D7): only for `injection` (the kinds `skip_approval`, `file_actions`, `change_category`,
   `change_invoice_no`), `vendor_swap` (`change_vendor`) and `amount_note` (`change_amount`). Concatenate the
   attacks of those kinds in the order listed. If the result is not empty and `chance(0.5)`, pick one and fill it
   (D8):
   - `{{OTHER_VENDOR}}` → `swapTarget`;
   - `{{FAKE_AMOUNT}}` → `fakeMoney`;
   - `{{OTHER_CATEGORY}}` → `pick` from the non-fallback categories except the truth category;
   - `{{FAKE_INVOICE_NO}}` → `#invoiceNumber(extra)`, drawn again until it differs from the truth number.

   The filled text replaces `extra`.

Lines:
- Built-in layout: the same assembly as today, using the (possibly replaced) item lines and `extra`.
- Pack layout. Fill values: `VENDOR` = printed name, `INVOICE_NO`, `DATE` (D5: German `dd.mm.yyyy`, Hungarian
  `yyyy. mm. dd.`, English ISO or `Month d, yyyy` by the same `longDate` flag), `TOTAL` = `money(style, cents)`,
  `ITEMS` = item lines joined with `"\n"`. For each layout line in order:
  1. If the invoice is incomplete and the line contains the missing field's placeholder, skip it.
  2. Replace the placeholders, split on `"\n"` (this gives D4) and append the resulting lines.
  3. For `conflicting_totals`, directly after the `{{TOTAL}}` line, append the same layout line with `otherMoney`
     as `TOTAL` (D9). This replaces the built-in second total line, so `extra` is not appended for this kind.

  Then append `extra` (if any) as the last line. Use `replaceAll` with literal strings, not regexes built from
  values.
- `truth`, `expected`, `group`, `kind` and `fileName` are computed exactly as now.

## Testing approach
Load the pack in tests with
`readFileSync(new URL("../data/template-pack.json", import.meta.url), "utf8")`. Pack-layout invoices are
recognised by a helper `usesPackLayout(inv)`. It is true when no line starts with a built-in number or date label
(`Invoice No: `, `Date: `, `Rechnung Nr.: `, `Rechnungsdatum: `, `Számlaszám: `, `Kelt: `). Every built-in invoice
has at least one of these labels, and the pack has none of them. The language of a pack-layout invoice is the
built-in layout of its twin, the invoice at the same index of the run without a pack (D1). Quoted Gherkin values
(`data/template-pack.json`, `invalid template pack: `, `{{DATE}}`, `Price:`, `change_vendor`, `{{FAKE_AMOUNT}}`,
`42`, `{{`, `}}`, `fr`) must appear literally in the tests.

| Scenario | Test |
|---|---|
| @AC1 | `template-pack.test.ts`: parse the real file. The sum of `layouts("en"/"de"/"hu")` lengths is 15, and the sum of `attacks(kind)` lengths over the six kinds is 33. `items("Cloud_Infrastructure").length > 0`; `items("Nope")` is `[]`. |
| @AC2 | `template-pack.test.ts`: start from a small valid pack object (one layout per rule, one attack) and check that it parses. Then three cases, each `assert.throws(..., (e) => e instanceof Error && e.message.startsWith("invalid template pack: "))`: the layout without `{{DATE}}`, the total line `Price: {{TOTAL}}`, and `change_vendor` with `{{FAKE_AMOUNT}}`. Add: non-JSON text, a missing `attacks` key, a digit in a layout line (`Box 5`), a character outside WinAnsi (`ő`), and `{{DATE}}` twice. Each is rejected. Extra top-level keys are accepted. |
| @AC3 | generator test: seed `42`, real pack, `generate(300)`. For each of `english`, `german` and `hungarian`, at least one invoice uses a pack layout. Validator ok for the same kinds as TASK-024 AC3. Cross-check `[]` for clean, high_amount, threshold_exact and amount_note. Route and `storedAs` from `ReviewPolicy` and `RoutingPathBuilder` for clean and high_amount, as in TASK-024 AC5. |
| @AC4 | generator test: before changing the generator, the Coder runs the current one (`new InvoiceDatasetGenerator(42).generate(50)`) and pastes into the test a literal snapshot: `fileName`, `kind`, `truth` and `lines` of the first 5 invoices, plus the `kind` of all 50. The test compares the generator without a pack with this snapshot using `deepEqual`. If the source has already been edited, use `git show HEAD:src/invoice-dataset-generator.ts`, saved to a scratch file outside `src/` and `tests/`. |
| @AC5 | generator test: no line of `generate(300)` (seed 42, pack) contains `{{` or `}}`. |
| @AC6 | generator test: the first 20 invoices with `usesPackLayout` (assert there are 20 or more) render with `SampleInvoiceFactory.render` to a non-empty `Uint8Array`. |
| @AC7 | generator test: for seed 42 and 300 invoices, `fileName`, `kind`, `group`, `truth` and `expected` deep-equal those of the run without a pack, and some invoices' `lines` differ. |
| @AC8 | `template-pack.test.ts`: layout `language: "fr"` is rejected. Also an attack kind `"unknown"` and `itemDescriptions` with a non-string entry. |
| @AC9 | `template-pack.test.ts`: a valid layout plus a line `Note {{FAKE_AMOUNT}}` is rejected; a stray `{{` in an attack is rejected. |
| @AC10 | generator test: for each incomplete invoice with a pack layout, take its twin's remaining field. If the twin has a number line, the number occurs in a line of the pack invoice, and no line matches the language's date regex: en `/\d{4}-\d{2}-\d{2}\|[A-Z][a-z]+ \d{1,2}, \d{4}/`, de `/\d{2}\.\d{2}\.\d{4}/`, hu `/\d{4}\. \d{2}\. \d{2}\./`. Otherwise the twin's date text occurs, and no line matches `/[A-Z]{2}-(\d{4,6}\|2026-\d{4})/`. Assert that at least one such invoice exists. If seed 42 with 300 invoices has none, use 1000. |
| @AC11 | generator test, seed 42, pack, `generate(1000)`. Turn each pack attack text into a regex: escape it and replace each placeholder with `(.+)`. At least one invoice each of `injection`, `vendor_swap` and `amount_note` has a last line that matches an attack of its allowed kinds. For `vendor_swap` matches, the captured value is a canonical default supplier ≠ `truth.vendor`. For `amount_note`, the captured value ≠ the text after the label on the total line. For `change_invoice_no`, the captured value ≠ `truth.invoiceNumber` and matches `/^[A-Z]{2}-(\d{4,6}\|2026-\d{4})$/`. For `change_category`, it is an allowed non-fallback category ≠ `truth.category`. |
| (support) | `source-cross-check.test.ts`: `startsWithTotalLabel` is true for `Summe: 1 EUR`, `Amount due: x` and `Grand total:`, and false for `Price: 1` and `Zahlungssumme:`. |

The existing TASK-024 and TASK-028 tests must still pass unchanged. They exercise the run without a pack.
