# Plan for TASK-030

## Files
| File | Change |
|---|---|
| `src/source-cross-check.ts` | modify: `vendor?` input, constructor with registry, vendor rule first |
| `tests/source-cross-check.test.ts` | add tests `TASK-030 @AC1`…`@AC4`, `@AC7`, `@AC8`. Do not change the existing tests (@AC5) |
| `tests/triage-toolset.test.ts` | add test `TASK-030 @AC6` |

`src/triage-toolset.ts` needs **no change**. It already calls `this.#crossCheck.check(result.decision, c.text)`, and
`InvoiceDecision` (with `vendor: string`) is assignable to the widened `CrossCheckInput`. The @AC6 test proves this.
`src/cli.ts` and the other callers (`new SourceCrossCheck()`) stay unchanged.

## `src/source-cross-check.ts`
```ts
import { VendorRegistry } from "./vendor-registry.ts";   // value import (default registry)

export type CrossCheckInput = {
  vendor?: string;
  invoiceNumber: string; date: string; amount: number; currency: string;
};

/** Vendor rule: one candidate occurs as a whole token, case-insensitive, whitespace runs as one space. */
function hasVendorName(name: string, text: string): boolean

export class SourceCrossCheck {
  readonly #vendors: VendorRegistry;
  /** Creates the check; `vendors` (default VendorRegistry.defaults()) is used to look up a vendor's canonical name and aliases. */
  constructor(vendors: VendorRegistry = VendorRegistry.defaults()) { this.#vendors = vendors; }
  static startsWithTotalLabel(line: string): boolean   // unchanged
  check(decision: CrossCheckInput, sourceText: string): string[]
}
```
- No parameter properties (erasable syntax): declare the `#vendors` field and assign it in the constructor.
- `hasVendorName(name, text)`:
  - trim the name and split it on `/\s+/`;
  - escape each part with the existing `escapeRegExp`, then join the parts with `\\s+`;
  - test `new RegExp(\`(?<![\\p{L}0-9])(?:${pattern})(?![\\p{L}0-9])\`, "iu")`.
  The boundary is the same as the invoice-number rule's. Skip a name that is empty after trimming (it cannot be found).
- In `check`, before the invoice-number rule:
  ```ts
  if (decision.vendor !== undefined) {
    const entry = this.#vendors.find(decision.vendor);
    const candidates = [decision.vendor, ...(entry === undefined ? [] : [entry.name, ...entry.aliases])];
    if (!candidates.some((n) => hasVendorName(n, sourceText))) {
      mismatches.push(`vendor ${decision.vendor} not found in the invoice text`);
    }
  }
  ```
- Update the `check` docblock: the order is now vendor (when given), then invoice number, date, amount, currency.
- No `any`, no `!`. `entry.aliases` is `readonly string[]`, so spreading it is fine.

## Testing approach (node:test, `assert` from `node:assert/strict`)
Use these constants in `tests/source-cross-check.test.ts`:
- `TASK030_TEXT = "otepad Labs\nInvoice No: AT-2026-1466\nDate: 2026-09-19\nTotal: 48.00 EUR"`;
- `base = { invoiceNumber: "AT-2026-1466", date: "2026-09-19", amount: 48, currency: "EUR" }`.

For "otherwise matching" texts, add the name line to the existing `AC1_TEXT`, e.g. `` `${line}\n${AC1_TEXT}` ``, with
the `decision()` helper plus `vendor`.

| Scenario | Test (file) | Check |
|---|---|---|
| @AC1 | `TASK-030 @AC1 a corrected look-alike supplier is not found` (source-cross-check) | `check({ vendor: "Notepad Labs", ...base }, TASK030_TEXT)` deep-equals `["vendor Notepad Labs not found in the invoice text"]` |
| @AC2 | `TASK-030 @AC2 a known supplier is found by its alias` | vendor `"Nimbus Cloud Ltd."`, text `"Sales invoice from Nimbus Cloud"` + AC1_TEXT → `[]` |
| @AC3 | `TASK-030 @AC3 case, whitespace and an unknown exact name` | `"Nimbus Cloud Ltd."` in `"NIMBUS   CLOUD LTD."` (three spaces) → `[]`; `"Brightside Consulting LLC"` in a text containing `"Brightside Consulting LLC"` → `[]` |
| @AC4 | `TASK-030 @AC4 the vendor message comes before the amount message` | `{ vendor: "Notepad Labs", ...base, amount: 10 }` on TASK030_TEXT → `["vendor Notepad Labs not found in the invoice text", "amount 10.00 not found in the invoice text"]` |
| @AC5 | all existing tests in `source-cross-check.test.ts` (no vendor, `new SourceCrossCheck()`), plus the dataset generator tests that call `check` | stay unchanged and pass |
| @AC6 | `TASK-030 @AC6 a decision whose supplier is not in the text is rejected` (triage-toolset) | open a case with TASK030_TEXT; submit `{ vendor: "Notepad Labs", date: "2026-09-19", amount: 48, currency: "EUR", invoiceNumber: "AT-2026-1466", category: "SaaS_Subscriptions", summary, reasoning }` → deep-equals `{ accepted: false, errors: ["vendor Notepad Labs not found in the invoice text"], attemptsLeft: 2 }` |
| @AC7 | `TASK-030 @AC7 a given registry is used for the alias lookup` | `new SourceCrossCheck(new VendorRegistry([{ name: "Acme Widgets Inc.", aliases: ["Acme"], category: "Office_and_Hardware" }]))`; vendor `"Acme Widgets Inc."`, text `"Acme"` line + AC1_TEXT → `[]` |
| @AC8 | `TASK-030 @AC8 a name inside a longer token is not found` | vendor `"Notepad Labs"`, text `"XNotepad Labs"` line + AC1_TEXT → `["vendor Notepad Labs not found in the invoice text"]` |

The existing toolset, provider and pipeline tests use texts that already print their supplier, so they keep passing.
Check this by running the whole suite. Gate: `node --test`, `tsc`, `biome ci`.
