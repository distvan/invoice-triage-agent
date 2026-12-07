# Plan: TASK-004 Source cross-check

## Files
- Create `src/source-cross-check.ts`: `export type CrossCheckInput`, `export class SourceCrossCheck` (named exports,
  no default export, no imports).
- Create `tests/source-cross-check.test.ts`: `node:test` unit tests.
- Nothing else changes (other `src/` files untouched; configuration files are protected).

## Design (`src/source-cross-check.ts`)

```ts
export type CrossCheckInput = { invoiceNumber: string; date: string; amount: number; currency: string };

/** Checks the key values of a validated decision against the raw invoice text, without an LLM. */
export class SourceCrossCheck {
  /** Returns one message per value not found in the text, in the order invoice number, date, amount, currency; [] if all are found. Never throws. */
  check(decision: CrossCheckInput, sourceText: string): string[]
}
```
No constructor parameters, no state; `check` is an instance method. Messages (exact):
`` `invoiceNumber ${decision.invoiceNumber} not found in the invoice text` ``,
`` `date ${decision.date} not found in the invoice text` ``,
`` `amount ${decision.amount.toFixed(2)} not found in the invoice text` `` (D6),
`` `currency ${decision.currency} not found in the invoice text` ``.

Module-level helpers (not exported; names are suggestions):

```ts
const MONTHS = ["January", ..., "December"] as const;
const SPACE = "[ \\u00A0]"; // only inside the number pattern

function escapeRegExp(text: string): string
  // text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")
  // WARNING: do NOT escape "-": with the "u" flag "\-" outside a class is a SyntaxError.

function hasInvoiceNumber(value: string, text: string): boolean
  // new RegExp(`(?<![\\p{L}0-9])${escapeRegExp(value)}(?![\\p{L}0-9])`, "iu").test(text)   (rule 1, D1)

function dateForms(date: string): string[]
  // split "YYYY-MM-DD" into y, mm, dd (strings, as given) ; d = String(Number(dd)) ; days = dd === d ? [dd] : [dd, d]
  // month = MONTHS[Number(mm) - 1]  (noUncheckedIndexedAccess: if undefined, return only the three ISO-like forms)
  // `${y}-${mm}-${dd}`, `${y}.${mm}.${dd}`, `${y}. ${mm}. ${dd}.`,
  // for each day of days: `${day}.${mm}.${y}`, `${day}/${mm}/${y}`, `${month} ${day}, ${y}`, `${day} ${month} ${y}`  (D4)

function hasDate(date: string, text: string): boolean
  // new RegExp(`(?<![0-9])(?:${dateForms(date).map(escapeRegExp).join("|")})(?![0-9])`, "i").test(text)  (rule 2, D3)

function textAmountsInCents(text: string): number[]   (rule 3, D5)
  // for each match of /[0-9]+(?:[.,  ][0-9]+)*/g  (one separator between digit groups):
  //   const run = match[0]; const last = Math.max(run.lastIndexOf(","), run.lastIndexOf("."));
  //   if (last >= 0) { const decimals = /^[0-9]+/.exec(run.slice(last + 1))?.[0] ?? "";
  //     if (decimals.length === 1 || decimals.length === 2) {
  //       push(digitsOf(run.slice(0, last)) * 100 + Number(decimals.padEnd(2, "0")));
  //       const rest = run.slice(last + 1 + decimals.length);       // "" or " 2026..." (spaces only)
  //       if (/[0-9]/.test(rest)) push(digitsOf(rest) * 100);
  //       continue; } }
  //   push(digitsOf(run) * 100);
  // digitsOf(s) = Number(s.replace(/[^0-9]/g, ""))

function hasAmount(amount: number, text: string): boolean
  // const cents = Math.round(amount * 100); return textAmountsInCents(text).includes(cents)

function hasCurrency(currency: string, text: string): boolean   (rule 4, D2)
  // word(w) = new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, "iu").test(text)
  // word(escapeRegExp(currency)) || (currency === "EUR" && text.includes("€"))
  //   || (currency === "USD" && text.includes("$")) || (currency === "HUF" && word("Ft"))
```
`check` pushes the messages in order: invoice number, date, amount, currency. Build regexes per call (no shared
`g`-flag state between calls; with `matchAll` a fresh global regex is fine). No `any`, no `!`; narrow
`RegExpExecArray` / array elements with checks or `?? ""`.

## Testing approach (`tests/source-cross-check.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import { type CrossCheckInput, SourceCrossCheck } from "../src/source-cross-check.ts"` (or a separate
`import type`). Helpers:
- `const crossCheck = new SourceCrossCheck();`
- `const AC1_TEXT = "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR";`
- `function decision(overrides: Partial<CrossCheckInput> = {}): CrossCheckInput` = `{ invoiceNumber: "NC-98421", date: "2026-11-28", amount: 145.5, currency: "EUR", ...overrides }`.
- Line prefixes so that only the value under test can fail:
  `NO_AMOUNT = "Invoice No: NC-98421\nDate: 2026-11-28\n"` (amount/currency tests),
  `NO_DATE = "Invoice No: NC-98421\nTotal: 145.50 EUR\n"` (date tests),
  `NO_INVOICE = "Date: 2026-11-28\nTotal: 145.50 EUR\n"` (invoice-number tests).
  A line break never joins numbers, so the prefix cannot change how the tested line is read.
Every quoted value of `acceptance.feature` must appear literally in the test file: write each example text and each
expected message as its own string literal (e.g. `NO_AMOUNT + "Total: 1.234,50 €"`). Exact results with
`assert.deepEqual(result, [...])`.

| Scenario | Test |
|---|---|
| @AC1 | `check(decision(), AC1_TEXT)` → `[]`. |
| @AC2 | `decision({ amount: 10 })`, AC1_TEXT → `["amount 10.00 not found in the invoice text"]`. |
| @AC3 | `decision({ invoiceNumber: "NC-9842" })`, AC1_TEXT → `["invoiceNumber NC-9842 not found in the invoice text"]`. |
| @AC4 | `NO_AMOUNT +` `"Total: 1.234,50 €"` / `"Total: 1 234,50 EUR"` with amount 1234.5, EUR; `"Összesen: 120 000 Ft"` with 120000, HUF → each `[]`. |
| @AC5 | `NO_DATE +` each of the four texts, date `"2026-11-28"` → `[]`. Extra: `"Date: NOVEMBER 28, 2026"`, `"Date: 2026.11.28"`, `"Date: 28.11.2026"` → `[]`. |
| @AC6 | `NO_DATE + "Date: 11/28/2026"` → `["date 2026-11-28 not found in the invoice text"]`. |
| @AC7 | `NO_AMOUNT + "Total: 145.50"`, currency USD → `["currency USD not found in the invoice text"]`. |
| @AC8 | `NO_AMOUNT + "Total: $145.50"`, currency USD → `[]`. |
| @AC9 | AC1_TEXT, `decision({ invoiceNumber: "NC-11111", date: "2025-01-31", amount: 99.99, currency: "USD" })` → the four messages in order. Extra: `check(decision(), "")` → four messages. |
| @AC10 | `NO_INVOICE + "invoice no: nc-98421"` → `[]`. |
| @AC11 | `NO_INVOICE +` `"Ref: XNC-98421"`, `"Ref: 7NC-98421"`, `"Ref: NC-98421é"` → each the invoice-number message. Extra: `"Ref: NC-984210 / NC-98421"` → `[]`. |
| @AC12 | `NO_DATE +` each of the five texts, date `"2026-03-05"` → `[]`. |
| @AC13 | `NO_DATE +` each text with its date → exactly the listed date message. |
| @AC14 | `NO_AMOUNT +` each text with its amount, EUR → `[]`. Extra: `NO_AMOUNT + "Total: 1 234,50 EUR"`, 1234.5 → `[]`; `"Total: -145.50 EUR"`, 145.5 → `[]`. |
| @AC15 | `NO_AMOUNT +` each text with its amount, EUR → `assert.ok(result.includes(message))`. |
| @AC16 | `NO_AMOUNT +` each text with its amount and currency → `[]`. |
| @AC17 | `NO_AMOUNT +` each text with its amount and currency → exactly the listed currency message. |
| @AC18 | `decision({ amount: 1234.5 })`, AC1_TEXT → `["amount 1234.50 not found in the invoice text"]`. |

Use a loop over an array of cases inside one `test` per scenario (or one `test` per case); the test name contains the
`@ACn` id.

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci` must all pass.
