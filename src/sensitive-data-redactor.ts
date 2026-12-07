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
  /** Replaces every match of each pattern, in fixed order, with `[KIND]` and counts the replacements per kind. */
  redact(text: string): RedactionResult {
    const counts: Record<RedactionKind, number> = { EMAIL: 0, IBAN: 0, BANK_ACCOUNT: 0, TAX_ID: 0 };
    let result = text;
    for (const rule of RULES) {
      result = result.replace(rule.pattern, () => {
        counts[rule.kind] += 1;
        return `[${rule.kind}]`;
      });
    }
    return { text: result, counts };
  }
}
