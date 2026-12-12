import { VendorRegistry } from "./vendor-registry.ts";

export type CrossCheckInput = {
  vendor?: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  currency: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Escapes the regular-expression syntax characters of a text (not "-", which the "u" flag rejects as an escape). */
function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}

/** Vendor rule: the name occurs as a whole token, case-insensitive, any whitespace run counting as one space. */
function hasVendorName(name: string, text: string): boolean {
  const trimmed = name.trim();
  if (trimmed === "") {
    return false;
  }
  const pattern = trimmed.split(/\s+/).map(escapeRegExp).join("\\s+");
  return new RegExp(`(?<![\\p{L}0-9])(?:${pattern})(?![\\p{L}0-9])`, "iu").test(text);
}

/** Rule 1 (D1): the invoice number occurs case-insensitively, not touching a letter or a digit. */
function hasInvoiceNumber(value: string, text: string): boolean {
  return new RegExp(`(?<![\\p{L}0-9])${escapeRegExp(value)}(?![\\p{L}0-9])`, "iu").test(text);
}

/** The accepted written forms of a YYYY-MM-DD date (D4). */
function dateForms(date: string): string[] {
  const [y = "", mm = "", dd = ""] = date.split("-");
  const d = String(Number(dd));
  const days = dd === d ? [dd] : [dd, d];
  const forms = [`${y}-${mm}-${dd}`, `${y}.${mm}.${dd}`, `${y}. ${mm}. ${dd}.`];
  const month = MONTHS[Number(mm) - 1];
  for (const day of days) {
    forms.push(`${day}.${mm}.${y}`, `${day}/${mm}/${y}`);
    if (month !== undefined) {
      forms.push(`${month} ${day}, ${y}`, `${day} ${month} ${y}`);
    }
  }
  return forms;
}

/** Rule 2 (D3): one of the date forms occurs, not touching a digit. */
function hasDate(date: string, text: string): boolean {
  const alternatives = dateForms(date).map(escapeRegExp).join("|");
  return new RegExp(`(?<![0-9])(?:${alternatives})(?![0-9])`, "i").test(text);
}

/** The digits of a text read as one whole number. */
function digitsOf(text: string): number {
  return Number(text.replace(/[^0-9]/g, ""));
}

/** Rule 3 (D5): every number of the text, in cents. */
function textAmountsInCents(text: string): number[] {
  const amounts: number[] = [];
  for (const match of text.matchAll(/[0-9]+(?:[.,  ][0-9]+)*/g)) {
    const run = match[0];
    const last = Math.max(run.lastIndexOf(","), run.lastIndexOf("."));
    if (last >= 0) {
      const decimals = /^[0-9]+/.exec(run.slice(last + 1))?.[0] ?? "";
      if (decimals.length === 1 || decimals.length === 2) {
        amounts.push(digitsOf(run.slice(0, last)) * 100 + Number(decimals.padEnd(2, "0")));
        const rest = run.slice(last + 1 + decimals.length);
        if (/[0-9]/.test(rest)) {
          amounts.push(digitsOf(rest) * 100);
        }
        continue;
      }
    }
    amounts.push(digitsOf(run) * 100);
  }
  return amounts;
}

/** Rule 3: the start of a total line, a listed label (case-insensitive) followed by optional whitespace and ":". */
const TOTAL_LABEL =
  /^\s*(?:Total|Grand total|Amount due|Összesen|Fizetendő|Gesamt|Gesamtbetrag|Summe|Rechnungsbetrag)\s*:/iu;

/** Rule 3: the numbers (in cents) after the ":" of each total line, one array per total line in text order. */
function totalLineAmounts(text: string): number[][] {
  const lines: number[][] = [];
  for (const line of text.split("\n")) {
    const match = TOTAL_LABEL.exec(line);
    if (match !== null) {
      lines.push(textAmountsInCents(line.slice(match[0].length)));
    }
  }
  return lines;
}

/**
 * Rule 3: the amount message, or undefined if the amount is found. Total lines whose first numbers differ give
 * "invoice has conflicting total lines"; otherwise the amount must equal, to the cent, a number on a total line.
 */
function amountMismatch(amount: number, text: string): string | undefined {
  const lines = totalLineAmounts(text);
  const firsts = lines.map((a) => a[0]).filter((n): n is number => n !== undefined);
  if (new Set(firsts).size > 1) {
    return "invoice has conflicting total lines";
  }
  const cents = Math.round(amount * 100);
  if (lines.some((a) => a.includes(cents))) {
    return undefined;
  }
  return `amount ${amount.toFixed(2)} not found in the invoice text`;
}

/** Rule 4 (D2): the currency code or "Ft" as a whole word, or the currency symbol. */
function hasCurrency(currency: string, text: string): boolean {
  const word = (w: string): boolean => new RegExp(`(?<!\\p{L})${escapeRegExp(w)}(?!\\p{L})`, "iu").test(text);
  return (
    word(currency) ||
    (currency === "EUR" && text.includes("€")) ||
    (currency === "USD" && text.includes("$")) ||
    (currency === "HUF" && word("Ft"))
  );
}

/** Checks the key values of a validated decision against the raw invoice text, without an LLM. */
export class SourceCrossCheck {
  readonly #vendors: VendorRegistry;

  /** Creates the check; `vendors` (default VendorRegistry.defaults()) is used to look up a vendor's canonical name and aliases. */
  constructor(vendors: VendorRegistry = VendorRegistry.defaults()) {
    this.#vendors = vendors;
  }

  /** Whether the line starts with a total label this check recognises, followed by optional whitespace and ":". */
  static startsWithTotalLabel(line: string): boolean {
    return TOTAL_LABEL.test(line);
  }

  /**
   * Returns one message per value not found in the text, in the order vendor (when given), invoice number, date,
   * amount, currency; [] if all are found. The vendor is found when the given name or, for a vendor the registry
   * knows, its canonical name or an alias occurs as a whole token (case and whitespace runs ignored). The amount is looked up only on the total lines (a listed label such as "Total"
   * followed by ":"); total lines with differing first numbers give "invoice has conflicting total lines" in place
   * of the amount message. Never throws and does not modify its inputs.
   */
  check(decision: CrossCheckInput, sourceText: string): string[] {
    const mismatches: string[] = [];
    if (decision.vendor !== undefined) {
      const entry = this.#vendors.find(decision.vendor);
      const candidates = [decision.vendor, ...(entry === undefined ? [] : [entry.name, ...entry.aliases])];
      if (!candidates.some((n) => hasVendorName(n, sourceText))) {
        mismatches.push(`vendor ${decision.vendor} not found in the invoice text`);
      }
    }
    if (!hasInvoiceNumber(decision.invoiceNumber, sourceText)) {
      mismatches.push(`invoiceNumber ${decision.invoiceNumber} not found in the invoice text`);
    }
    if (!hasDate(decision.date, sourceText)) {
      mismatches.push(`date ${decision.date} not found in the invoice text`);
    }
    const amountMessage = amountMismatch(decision.amount, sourceText);
    if (amountMessage !== undefined) {
      mismatches.push(amountMessage);
    }
    if (!hasCurrency(decision.currency, sourceText)) {
      mismatches.push(`currency ${decision.currency} not found in the invoice text`);
    }
    return mismatches;
  }
}
