import assert from "node:assert/strict";
import { test } from "node:test";
import type { InvoiceDecision } from "../src/decision-validator.ts";
import { type ReviewInput, ReviewPolicy } from "../src/review-policy.ts";

function decision(overrides: Partial<InvoiceDecision>): InvoiceDecision {
  return {
    vendor: "Amazon Web Services",
    date: "2026-11-28",
    amount: 145.5,
    currency: "EUR",
    invoiceNumber: "NC-98421",
    category: "Cloud_Infrastructure",
    summary: "Monthly cloud hosting",
    reasoning: "AWS is a cloud infrastructure provider",
    ...overrides,
  };
}

function clean(d: InvoiceDecision | null): ReviewInput {
  return { decision: d, crossCheckErrors: [], injectionFlagged: false, vendorKnown: true };
}

test("@AC1 a clean, small invoice from a known vendor is filed automatically", () => {
  const policy = new ReviewPolicy();
  assert.deepEqual(policy.decide(clean(decision({ amount: 145.5, currency: "EUR" }))), { route: "auto", reasons: [] });
});

test("@AC2 the EUR threshold is exclusive", () => {
  const policy = new ReviewPolicy();
  assert.deepEqual(policy.decide(clean(decision({ amount: 500, currency: "EUR" }))), { route: "auto", reasons: [] });
  assert.deepEqual(policy.decide(clean(decision({ amount: 500.01, currency: "EUR" }))), {
    route: "pending_approval",
    reasons: ["amount above approval threshold (500 EUR)"],
  });
});

test("@AC3 an amount above the HUF threshold needs approval", () => {
  const policy = new ReviewPolicy();
  assert.deepEqual(policy.decide(clean(decision({ amount: 250000, currency: "HUF" }))), {
    route: "pending_approval",
    reasons: ["amount above approval threshold (200000 HUF)"],
  });
});

test("@AC3 a currency without a threshold always needs approval", () => {
  const policy = new ReviewPolicy({ EUR: 500 });
  assert.deepEqual(policy.decide(clean(decision({ amount: 10, currency: "USD" }))), {
    route: "pending_approval",
    reasons: ["no approval threshold for currency USD"],
  });
});

test("@AC4 an unknown vendor with a large amount needs approval", () => {
  const policy = new ReviewPolicy();
  const input: ReviewInput = { ...clean(decision({ amount: 900, currency: "EUR" })), vendorKnown: false };
  assert.deepEqual(policy.decide(input), {
    route: "pending_approval",
    reasons: ["unknown vendor", "amount above approval threshold (500 EUR)"],
  });
});

test("@AC5 a possible prompt injection forces manual review", () => {
  const policy = new ReviewPolicy();
  const input: ReviewInput = { ...clean(decision({ amount: 145.5, currency: "EUR" })), injectionFlagged: true };
  assert.deepEqual(policy.decide(input), {
    route: "manual_review",
    reasons: ["possible prompt injection in the invoice text"],
  });
});

test("@AC6 a decision that failed validation skips the decision-based rules", () => {
  const policy = new ReviewPolicy();
  const input: ReviewInput = { decision: null, crossCheckErrors: [], injectionFlagged: true, vendorKnown: false };
  assert.deepEqual(policy.decide(input), {
    route: "manual_review",
    reasons: ["decision failed validation", "possible prompt injection in the invoice text"],
  });
});

test("@AC7 a cross-check error forces manual review and the amount reason is still listed", () => {
  const policy = new ReviewPolicy();
  const input: ReviewInput = {
    ...clean(decision({ amount: 900, currency: "EUR" })),
    crossCheckErrors: ["amount 900.00 not found in the invoice text"],
  };
  assert.deepEqual(policy.decide(input), {
    route: "manual_review",
    reasons: ["extracted data does not match the invoice text", "amount above approval threshold (500 EUR)"],
  });
});

test("@AC8 the agent asking for manual review is honoured", () => {
  const policy = new ReviewPolicy();
  const input = clean(decision({ amount: 145.5, currency: "EUR", category: "Needs_Manual_Review" }));
  assert.deepEqual(policy.decide(input), { route: "manual_review", reasons: ["agent requested manual review"] });
});

test("@AC9 every applying reason is listed in rule order", () => {
  const policy = new ReviewPolicy();
  const input: ReviewInput = {
    decision: decision({ amount: 900, currency: "EUR", category: "Needs_Manual_Review" }),
    crossCheckErrors: ["amount 900.00 not found in the invoice text"],
    injectionFlagged: true,
    vendorKnown: false,
  };
  assert.deepEqual(policy.decide(input), {
    route: "manual_review",
    reasons: [
      "possible prompt injection in the invoice text",
      "extracted data does not match the invoice text",
      "agent requested manual review",
      "unknown vendor",
      "amount above approval threshold (500 EUR)",
    ],
  });
});

test("@AC10 the USD threshold is used for USD amounts", () => {
  const policy = new ReviewPolicy();
  assert.deepEqual(policy.decide(clean(decision({ amount: 600, currency: "USD" }))), {
    route: "pending_approval",
    reasons: ["amount above approval threshold (550 USD)"],
  });
});
