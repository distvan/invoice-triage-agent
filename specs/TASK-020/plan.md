# Plan for TASK-020: Sensitive data redactor

## Files
- Create `src/sensitive-data-redactor.ts` (class `SensitiveDataRedactor`, named export, no default export).
- Create `tests/sensitive-data-redactor.test.ts`.
- No other file changes. No new dependencies (no imports needed in `src/`).

## `src/sensitive-data-redactor.ts`
```ts
export type RedactionKind = "EMAIL" | "IBAN" | "BANK_ACCOUNT" | "TAX_ID";
export type RedactionResult = { text: string; counts: Record<RedactionKind, number> };

const RULES: readonly { kind: RedactionKind; pattern: RegExp }[] = [
  { kind: "EMAIL", pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { kind: "IBAN", pattern: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g },
  { kind: "BANK_ACCOUNT", pattern: /\b\d{8}-\d{8}(?:-\d{8})?\b/g },
  { kind: "TAX_ID", pattern: /\b\d{8}-\d-\d{2}\b|\b(?:HU\d{8}|DE\d{9}|ATU\d{8}|GB\d{9})\b/g },
];

/** Replaces e-mail addresses, IBANs, Hungarian bank account numbers and tax/VAT numbers with placeholders. */
export class SensitiveDataRedactor {
  /** Replaces every match of each pattern, in fixed order, with `[KIND]` and counts replacements per kind. */
  redact(text: string): RedactionResult { ... }
}
```
- Patterns exactly as in the task; flag `g` only (no `i`, no `u`, no `m`/`s`), so matching is case-sensitive and the
  regexes are not stateful across calls when used with `String.prototype.replace` (replace resets `lastIndex`).
- Implementation: start `counts` as `{ EMAIL: 0, IBAN: 0, BANK_ACCOUNT: 0, TAX_ID: 0 }`; for each rule in order,
  `result = result.replace(rule.pattern, () => { counts[rule.kind] += 1; return \`[${rule.kind}]\`; })`.
  Use a replacer function (not a replacement string) so `$` sequences are never interpreted.
- Class has no fields and no constructor. Docblocks on the class and `redact`.

## Testing approach (`tests/sensitive-data-redactor.test.ts`, `node:test` + `node:assert/strict`)
Import `{ SensitiveDataRedactor } from "../src/sensitive-data-redactor.ts"`. Use `assert.deepEqual` on the whole
result `{ text, counts }` where practical. Every quoted value of `acceptance.feature` must appear literally in the tests.

| Scenario | Test |
|---|---|
| @AC1 | `redact("IBAN: DE89 3704 0044 0532 0130 00")` deep-equals `{ text: "IBAN: [IBAN]", counts: { EMAIL: 0, IBAN: 1, BANK_ACCOUNT: 0, TAX_ID: 0 } }` |
| @AC2 | for `"HU42 1177 3016 1111 1018 0000 0000"` and `"DE89370400440532013000"`: text `"[IBAN]"`, counts IBAN 1, others 0 |
| @AC3 | `"Bankszámla: 11773016-11111018"` → `"Bankszámla: [BANK_ACCOUNT]"`; `"11773016-11111018-00000000"` → `"[BANK_ACCOUNT]"`; BANK_ACCOUNT 1, others 0 |
| @AC4 | `"Adószám: 12345678-2-41"` → `"Adószám: [TAX_ID]"`; `"VAT: HU12345678"` → `"VAT: [TAX_ID]"`; `"USt-IdNr.: DE123456789"` → `"USt-IdNr.: [TAX_ID]"`; TAX_ID 1, others 0 |
| @AC5 | `"Contact: billing@nimbus-cloud.example"` → `"Contact: [EMAIL]"`; EMAIL 1, others 0 |
| @AC6 | each of `"Nimbus Cloud Ltd.\nInvoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"` (real `\n` line breaks), `"Rechnung Nr.: SC-2026-1107"`, `"Számlaszám: VE-2026-0042"`, `"Kelt: 2026. 11. 10."`, `"Összesen: 84 500 Ft"`: text equals input, all four counts 0 |
| @AC7 | input e.g. `"Contact: billing@nimbus-cloud.example\nIBAN: DE89 3704 0044 0532 0130 00\nCC: accounts@example.com"`: EMAIL 2, IBAN 1, `result.text.split("\n").length === 3`; also assert the exact text `"Contact: [EMAIL]\nIBAN: [IBAN]\nCC: [EMAIL]"` |

Additionally: calling `redact` twice on the same input on one instance gives the same result (guards against `g`-flag
state).

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`), `biome ci` must all pass.
