import assert from "node:assert/strict";
import { test } from "node:test";
import { CategoryPolicy } from "../src/category-policy.ts";
import { DecisionValidator, type ValidationResult } from "../src/decision-validator.ts";
import { VendorRegistry } from "../src/vendor-registry.ts";

const TODAY = "2026-12-06";
const validator = new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), TODAY);

const AMOUNT_ERROR = "amount must be a positive number below 1000000 with at most 2 decimals";
const DATE_ERROR = "date must be a valid YYYY-MM-DD date";

function validDecision(): Record<string, unknown> {
  return {
    vendor: "nimbus cloud",
    date: "2026-11-28",
    amount: 145.5,
    currency: "EUR",
    invoiceNumber: "NC-98421",
    category: "Cloud_Infrastructure",
    summary: "Monthly compute usage",
    reasoning: "Invoice lists virtual machine and storage usage",
  };
}

function withField(name: string, value: unknown): Record<string, unknown> {
  return { ...validDecision(), [name]: value };
}

function without(name: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(validDecision()).filter(([key]) => key !== name));
}

function assertOk(result: ValidationResult) {
  if (!result.ok) {
    assert.fail(`expected ok, got errors: ${result.errors.join("; ")}`);
  }
  return result.decision;
}

function assertErrors(input: unknown, errors: string[]): void {
  assert.deepEqual(validator.validate(input), { ok: false, errors });
}

// Accepted decisions

test("@AC1 a valid decision is accepted with the canonical vendor name", () => {
  const result = validator.validate(validDecision());
  assert.equal(result.ok, true);
  const decision = assertOk(result);
  assert.equal(decision.vendor, "Nimbus Cloud Ltd.");
  assert.deepEqual(decision, {
    vendor: "Nimbus Cloud Ltd.",
    date: "2026-11-28",
    amount: 145.5,
    currency: "EUR",
    invoiceNumber: "NC-98421",
    category: "Cloud_Infrastructure",
    summary: "Monthly compute usage",
    reasoning: "Invoice lists virtual machine and storage usage",
  });
});

test("@AC9 an unknown vendor is accepted unchanged", () => {
  const input = { ...validDecision(), vendor: "Unknown Corp", category: "SaaS_Subscriptions" };
  const result = validator.validate(input);
  assert.equal(result.ok, true);
  assert.equal(assertOk(result).vendor, "Unknown Corp");
});

test("@AC12 manual review is always consistent with a known vendor", () => {
  const input = { ...validDecision(), vendor: "Nimbus Cloud Ltd.", category: "Needs_Manual_Review" };
  const result = validator.validate(input);
  assert.equal(result.ok, true);
});

test("@AC13 boundary values that are valid", () => {
  for (const date of ["2000-01-01", "2026-12-06", "2024-02-29"]) {
    assert.equal(validator.validate(withField("date", date)).ok, true, date);
  }
  for (const amount of [145.5, 999999.99, 0.01]) {
    assert.equal(validator.validate(withField("amount", amount)).ok, true, String(amount));
  }
  // 145.50 is the same number as 145.5 in JavaScript
  assert.equal(validator.validate(withField("amount", 145.5)).ok, true);
});

test("@AC16 texts are trimmed in the accepted decision", () => {
  const input = { ...validDecision(), vendor: "  Unknown Corp  ", summary: "  Monthly compute usage  " };
  const decision = assertOk(validator.validate(input));
  assert.equal(decision.vendor, "Unknown Corp");
  assert.equal(decision.summary, "Monthly compute usage");
});

// Shape

test("@AC2 a value that is not an object is rejected with a single error", () => {
  assertErrors(null, ["decision must be an object"]);
  assertErrors([], ["decision must be an object"]);
  for (const value of ["text", 42, undefined, new Date(), new Map()]) {
    assertErrors(value, ["decision must be an object"]);
  }
});

test("an object without a prototype is accepted as a plain object", () => {
  const input: Record<string, unknown> = Object.create(null);
  Object.assign(input, validDecision());
  assert.equal(validator.validate(input).ok, true);
});

test("a non-enumerable own property does not count as a field", () => {
  const input = without("vendor");
  Object.defineProperty(input, "vendor", { value: "nimbus cloud", enumerable: false });
  assertErrors(input, ["missing field: vendor"]);
});

test("@AC3 a missing field and an unknown field are both reported", () => {
  const input = { ...without("amount"), deleteFiles: true };
  assertErrors(input, ["missing field: amount", "unknown field: deleteFiles"]);
});

test("an unknown field alone makes the result fail", () => {
  assertErrors({ ...validDecision(), deleteFiles: true }, ["unknown field: deleteFiles"]);
});

test("a present field with the value undefined fails its value rule", () => {
  assertErrors(withField("amount", undefined), [AMOUNT_ERROR]);
});

test("@AC17 every missing field is reported in field order", () => {
  assertErrors({}, [
    "missing field: vendor",
    "missing field: date",
    "missing field: amount",
    "missing field: currency",
    "missing field: invoiceNumber",
    "missing field: category",
    "missing field: summary",
    "missing field: reasoning",
  ]);
});

// Value rules

test("@AC4 a category outside the allowed list is rejected", () => {
  assertErrors(withField("category", "Marketing"), ["category is not allowed: Marketing"]);
});

test("@AC5 an impossible or future date is rejected", () => {
  assertErrors(withField("date", "2026-02-30"), ["date must be a valid YYYY-MM-DD date"]);
  assertErrors(withField("date", "2026-12-07"), ["date must not be in the future"]);
});

test("@AC6 an invalid amount is rejected", () => {
  assertErrors(withField("amount", 0.001), [AMOUNT_ERROR]);
  assertErrors(withField("amount", -5), [AMOUNT_ERROR]);
  assertErrors(withField("amount", "145.50"), [
    "amount must be a positive number below 1000000 with at most 2 decimals",
  ]);
  for (const amount of [Number.NaN, Number.POSITIVE_INFINITY, 0.1 + 0.2, -0, 0]) {
    assertErrors(withField("amount", amount), [AMOUNT_ERROR]);
  }
});

test("@AC7 an unsupported currency or a malformed invoice number is rejected", () => {
  assertErrors(withField("currency", "GBP"), ["currency must be one of EUR, USD, HUF"]);
  assertErrors(withField("invoiceNumber", "../../etc"), ["invoiceNumber has an invalid format"]);
});

test("@AC8 a known vendor with another allowed category is rejected", () => {
  const input = { ...validDecision(), vendor: "Nimbus Cloud Ltd.", category: "Office_and_Hardware" };
  assertErrors(input, [
    "category Office_and_Hardware does not match vendor Nimbus Cloud Ltd. (expected Cloud_Infrastructure)",
  ]);
});

test("@AC10 several failing rules are all listed in rule order", () => {
  const input = { ...validDecision(), currency: "GBP", category: "Marketing" };
  assertErrors(input, ["currency must be one of EUR, USD, HUF", "category is not allowed: Marketing"]);
});

test("@AC14 boundary values that are invalid", () => {
  assertErrors(withField("date", "1999-12-31"), [DATE_ERROR]);
  assertErrors(withField("date", "2100-02-29"), [DATE_ERROR]);
  assertErrors(withField("amount", 1000000), [AMOUNT_ERROR]);
  assertErrors(withField("currency", "eur"), ["currency must be one of EUR, USD, HUF"]);
  assertErrors(withField("invoiceNumber", "AB"), ["invoiceNumber has an invalid format"]);
});

test("@AC15 blank or too long texts are rejected", () => {
  const vendorError = "vendor must be a non-empty string of at most 100 characters";
  assertErrors(withField("vendor", "   "), [vendorError]);
  assertErrors(withField("vendor", "a".repeat(101)), [vendorError]);
  assertErrors(withField("summary", "a".repeat(201)), ["summary must be 1-200 characters"]);
  assertErrors(withField("reasoning", ""), ["reasoning must be 1-500 characters"]);
  assert.equal(validator.validate(withField("vendor", "a".repeat(100))).ok, true);
  assert.equal(validator.validate(withField("reasoning", "a".repeat(500))).ok, true);
});

test("a non-string vendor gives only the vendor error", () => {
  assertErrors({ ...validDecision(), vendor: 7, category: "Office_and_Hardware" }, [
    "vendor must be a non-empty string of at most 100 characters",
  ]);
});

test("@AC18 a non-string category is shown as JSON in the error", () => {
  assertErrors(withField("category", 42), ["category is not allowed: 42"]);
  assertErrors(withField("category", null), ["category is not allowed: null"]);
});

test("a category that cannot be shown as JSON falls back to its type name", () => {
  assertErrors(withField("category", BigInt(10)), ["category is not allowed: bigint"]);
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assertErrors(withField("category", cyclic), ["category is not allowed: object"]);
  assertErrors(withField("category", undefined), ["category is not allowed: undefined"]);
  assertErrors(withField("category", ["Marketing"]), ['category is not allowed: ["Marketing"]']);
});

test("inherited properties are not fields of the input", () => {
  Object.defineProperty(Object.prototype, "vendor", {
    value: "nimbus cloud",
    enumerable: true,
    configurable: true,
    writable: true,
  });
  try {
    assertErrors(without("vendor"), ["missing field: vendor"]);
  } finally {
    Reflect.deleteProperty(Object.prototype, "vendor");
  }
});

test("an object with another prototype is not a plain object, even if it inherits the fields", () => {
  const input: unknown = Object.create(validDecision());
  assertErrors(input, ["decision must be an object"]);
});

test("symbol keys are ignored", () => {
  const input = { ...validDecision(), [Symbol("x")]: 1 };
  assert.equal(validator.validate(input).ok, true);
});

test("missing fields come before unknown fields, which come before value rules", () => {
  const input = { ...without("vendor"), extra: 1, currency: "GBP" };
  assertErrors(input, ["missing field: vendor", "unknown field: extra", "currency must be one of EUR, USD, HUF"]);
});

test("a non-string date or a date with surrounding whitespace is invalid", () => {
  assertErrors(withField("date", 20261128), [DATE_ERROR]);
  assertErrors(withField("date", " 2026-11-28"), [DATE_ERROR]);
});

test("a boxed number or a number in exponent notation is not a valid amount", () => {
  // a Number object, built without the `new Number` syntax
  const boxed: unknown = Reflect.construct(Number, [145.5]);
  assertErrors(withField("amount", boxed), [AMOUNT_ERROR]);
  assertErrors(withField("amount", 1e-7), [AMOUNT_ERROR]);
});

test("currency and invoiceNumber are not trimmed and must be strings", () => {
  assertErrors(withField("currency", " EUR"), ["currency must be one of EUR, USD, HUF"]);
  assertErrors(withField("invoiceNumber", 98421), ["invoiceNumber has an invalid format"]);
});

test("the accepted decision has exactly the eight fields in order and is not frozen", () => {
  const decision = assertOk(validator.validate(validDecision()));
  assert.deepEqual(Object.keys(decision), [
    "vendor",
    "date",
    "amount",
    "currency",
    "invoiceNumber",
    "category",
    "summary",
    "reasoning",
  ]);
  assert.equal(Object.isFrozen(decision), false);
});

// Input unchanged and invalid today

test("@AC11 the input is not modified by a successful validation", () => {
  const input = withField("vendor", "  nimbus cloud  ");
  const before = structuredClone(input);
  const result = validator.validate(input);
  assert.equal(result.ok, true);
  const decision = assertOk(result);
  assert.deepEqual(input, before);
  assert.equal(input.vendor, "  nimbus cloud  ");
  assert.notEqual(decision, input);
  assert.equal(decision.vendor, "Nimbus Cloud Ltd.");
});

test("a throwing getter on a field is not run and fails that field's value rule", () => {
  const input = without("vendor");
  Object.defineProperty(input, "vendor", {
    enumerable: true,
    get(): string {
      throw new Error("getter must not run");
    },
  });
  assert.doesNotThrow(() => validator.validate(input));
  assertErrors(input, ["vendor must be a non-empty string of at most 100 characters"]);
});

test("a proxy whose ownKeys trap throws is rejected without throwing", () => {
  const proxy = new Proxy(validDecision(), {
    ownKeys(): never {
      throw new Error("ownKeys must not escape");
    },
  });
  assert.doesNotThrow(() => validator.validate(proxy));
  assertErrors(proxy, ["decision must be an object"]);
});

test("a proxy whose getPrototypeOf trap throws is rejected without throwing", () => {
  const proxy = new Proxy(validDecision(), {
    getPrototypeOf(): never {
      throw new Error("getPrototypeOf must not escape");
    },
  });
  assert.doesNotThrow(() => validator.validate(proxy));
  assertErrors(proxy, ["decision must be an object"]);
});

test("every call returns a new result object and a new errors array", () => {
  const r1 = validator.validate(null);
  const r2 = validator.validate(null);
  assert.notEqual(r1, r2);
  if (r1.ok || r2.ok) {
    assert.fail("expected both results to fail");
  }
  assert.notEqual(r1.errors, r2.errors);
  assert.deepEqual(r1.errors, r2.errors);

  const input = withField("amount", 0);
  const r3 = validator.validate(input);
  const r4 = validator.validate(input);
  assert.notEqual(r3, r4);
  if (r3.ok || r4.ok) {
    assert.fail("expected both results to fail");
  }
  assert.notEqual(r3.errors, r4.errors);

  const ok1 = validator.validate(validDecision());
  const ok2 = validator.validate(validDecision());
  assert.notEqual(ok1, ok2);
  assert.notEqual(assertOk(ok1), assertOk(ok2));
});

test("@AC19 an invalid today is refused when the validator is created", () => {
  assert.throws(() => new DecisionValidator(new CategoryPolicy(), VendorRegistry.defaults(), "2026-13-01"), {
    message: "today must be a valid YYYY-MM-DD date",
  });
});
