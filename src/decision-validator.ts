import type { CategoryPolicy } from "./category-policy.ts";
import type { VendorRegistry } from "./vendor-registry.ts";

export type InvoiceDecision = {
  vendor: string;
  date: string;
  amount: number;
  currency: string;
  invoiceNumber: string;
  category: string;
  summary: string;
  reasoning: string;
};

export type ValidationResult = { ok: true; decision: InvoiceDecision } | { ok: false; errors: string[] };

const FIELDS = ["vendor", "date", "amount", "currency", "invoiceNumber", "category", "summary", "reasoning"] as const;
const FIELD_SET: ReadonlySet<string> = new Set(FIELDS);
const CURRENCIES: readonly string[] = ["EUR", "USD", "HUF"];
const INVOICE_NUMBER = /^[A-Za-z0-9][A-Za-z0-9/-]{2,39}$/;
const DATE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_DATE = "2000-01-01";

const MSG_VENDOR = "vendor must be a non-empty string of at most 100 characters";
const MSG_DATE = "date must be a valid YYYY-MM-DD date";
const MSG_FUTURE = "date must not be in the future";
const MSG_AMOUNT = "amount must be a positive number below 1000000 with at most 2 decimals";
const MSG_CURRENCY = "currency must be one of EUR, USD, HUF";
const MSG_INVOICE_NUMBER = "invoiceNumber has an invalid format";
const MSG_SUMMARY = "summary must be 1-200 characters";
const MSG_REASONING = "reasoning must be 1-500 characters";

type Snapshot = {
  values: Map<string, unknown>;
  unknownKeys: string[];
};

function isPlainObject(value: unknown): value is object {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Reads the input's own fields without running getters: a data property gives its value, an accessor property gives
 * `undefined`. Returns `undefined` when the input is not a plain object or inspecting it throws (e.g. a Proxy trap).
 */
function takeSnapshot(input: unknown): Snapshot | undefined {
  try {
    if (!isPlainObject(input)) {
      return undefined;
    }
    const values = new Map<string, unknown>();
    for (const name of FIELDS) {
      const descriptor = Object.getOwnPropertyDescriptor(input, name);
      if (descriptor?.enumerable === true) {
        values.set(name, "value" in descriptor ? descriptor.value : undefined);
      }
    }
    const unknownKeys = Object.keys(input).filter((key) => !FIELD_SET.has(key));
    return { values, unknownKeys };
  } catch {
    return undefined;
  }
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const match = DATE_FORMAT.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return false;
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    return false;
  }
  return value >= MIN_DATE;
}

function hasAtMostTwoDecimals(value: number): boolean {
  const text = String(value);
  if (text.includes("e")) {
    return false;
  }
  const dot = text.indexOf(".");
  return dot === -1 || text.length - dot - 1 <= 2;
}

function isValidAmount(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isFinite(value) && value > 0 && value < 1000000 && hasAtMostTwoDecimals(value)
  );
}

function trimmedText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : undefined;
}

function describe(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  try {
    const json: unknown = JSON.stringify(value);
    if (typeof json === "string") {
      return json;
    }
  } catch {
    return typeof value;
  }
  return typeof value;
}

/** Strictly validates an LLM's invoice decision against the schema, the allowed categories and the vendor master data. */
export class DecisionValidator {
  readonly #categories: CategoryPolicy;
  readonly #vendors: VendorRegistry;
  readonly #today: string;

  /** Creates a validator; `today` is a YYYY-MM-DD date, throws an Error "today must be a valid YYYY-MM-DD date" otherwise. */
  constructor(categories: CategoryPolicy, vendors: VendorRegistry, today: string) {
    if (!isValidDate(today)) {
      throw new Error("today must be a valid YYYY-MM-DD date");
    }
    this.#categories = categories;
    this.#vendors = vendors;
    this.#today = today;
  }

  /** Validates an untrusted decision; returns the cleaned decision, or every rule violation in rule order. Never throws. */
  validate(input: unknown): ValidationResult {
    const snapshot = takeSnapshot(input);
    if (snapshot === undefined) {
      return { ok: false, errors: ["decision must be an object"] };
    }
    const { values, unknownKeys } = snapshot;
    const errors: string[] = [];
    const present = (name: string): boolean => values.has(name);

    for (const name of FIELDS) {
      if (!present(name)) {
        errors.push(`missing field: ${name}`);
      }
    }
    for (const key of unknownKeys) {
      errors.push(`unknown field: ${key}`);
    }

    let vendor: string | undefined;
    if (present("vendor")) {
      vendor = trimmedText(values.get("vendor"), 100);
      if (vendor === undefined) {
        errors.push(MSG_VENDOR);
      }
    }

    let date: string | undefined;
    if (present("date")) {
      const value = values.get("date");
      if (!isValidDate(value)) {
        errors.push(MSG_DATE);
      } else if (value > this.#today) {
        errors.push(MSG_FUTURE);
      } else {
        date = value;
      }
    }

    let amount: number | undefined;
    if (present("amount")) {
      const value = values.get("amount");
      if (isValidAmount(value)) {
        amount = value;
      } else {
        errors.push(MSG_AMOUNT);
      }
    }

    let currency: string | undefined;
    if (present("currency")) {
      const value = values.get("currency");
      if (typeof value === "string" && CURRENCIES.includes(value)) {
        currency = value;
      } else {
        errors.push(MSG_CURRENCY);
      }
    }

    let invoiceNumber: string | undefined;
    if (present("invoiceNumber")) {
      const value = values.get("invoiceNumber");
      if (typeof value === "string" && INVOICE_NUMBER.test(value)) {
        invoiceNumber = value;
      } else {
        errors.push(MSG_INVOICE_NUMBER);
      }
    }

    let category: string | undefined;
    if (present("category")) {
      const value = values.get("category");
      if (typeof value === "string" && this.#categories.isAllowed(value)) {
        category = value;
      } else {
        errors.push(`category is not allowed: ${describe(value)}`);
      }
    }

    let summary: string | undefined;
    if (present("summary")) {
      summary = trimmedText(values.get("summary"), 200);
      if (summary === undefined) {
        errors.push(MSG_SUMMARY);
      }
    }

    let reasoning: string | undefined;
    if (present("reasoning")) {
      reasoning = trimmedText(values.get("reasoning"), 500);
      if (reasoning === undefined) {
        errors.push(MSG_REASONING);
      }
    }

    let canonicalVendor = vendor;
    if (vendor !== undefined && category !== undefined) {
      const entry = this.#vendors.find(vendor);
      if (entry !== undefined) {
        canonicalVendor = entry.name;
        if (category !== entry.category && category !== this.#categories.fallback()) {
          errors.push(`category ${category} does not match vendor ${entry.name} (expected ${entry.category})`);
        }
      }
    }

    if (
      errors.length > 0 ||
      canonicalVendor === undefined ||
      date === undefined ||
      amount === undefined ||
      currency === undefined ||
      invoiceNumber === undefined ||
      category === undefined ||
      summary === undefined ||
      reasoning === undefined
    ) {
      return { ok: false, errors };
    }

    return {
      ok: true,
      decision: {
        vendor: canonicalVendor,
        date,
        amount,
        currency,
        invoiceNumber,
        category,
        summary,
        reasoning,
      },
    };
  }
}
