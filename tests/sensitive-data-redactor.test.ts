import assert from "node:assert/strict";
import { test } from "node:test";
import { SensitiveDataRedactor } from "../src/sensitive-data-redactor.ts";

const zero = { EMAIL: 0, IBAN: 0, BANK_ACCOUNT: 0, TAX_ID: 0 };

test("@AC1 a spaced IBAN is redacted and counted", () => {
  const result = new SensitiveDataRedactor().redact("IBAN: DE89 3704 0044 0532 0130 00");
  assert.deepEqual(result, {
    text: "IBAN: [IBAN]",
    counts: { EMAIL: 0, IBAN: 1, BANK_ACCOUNT: 0, TAX_ID: 0 },
  });
});

test("@AC2 IBANs in other layouts are redacted", () => {
  const redactor = new SensitiveDataRedactor();
  for (const input of ["HU42 1177 3016 1111 1018 0000 0000", "DE89370400440532013000"]) {
    assert.deepEqual(redactor.redact(input), { text: "[IBAN]", counts: { ...zero, IBAN: 1 } });
  }
});

test("@AC3 Hungarian bank account numbers are redacted", () => {
  const redactor = new SensitiveDataRedactor();
  assert.deepEqual(redactor.redact("Bankszámla: 11773016-11111018"), {
    text: "Bankszámla: [BANK_ACCOUNT]",
    counts: { ...zero, BANK_ACCOUNT: 1 },
  });
  assert.deepEqual(redactor.redact("11773016-11111018-00000000"), {
    text: "[BANK_ACCOUNT]",
    counts: { ...zero, BANK_ACCOUNT: 1 },
  });
});

test("@AC4 tax and VAT numbers are redacted", () => {
  const redactor = new SensitiveDataRedactor();
  const cases: [string, string][] = [
    ["Adószám: 12345678-2-41", "Adószám: [TAX_ID]"],
    ["VAT: HU12345678", "VAT: [TAX_ID]"],
    ["USt-IdNr.: DE123456789", "USt-IdNr.: [TAX_ID]"],
  ];
  for (const [input, output] of cases) {
    assert.deepEqual(redactor.redact(input), { text: output, counts: { ...zero, TAX_ID: 1 } });
  }
});

test("@AC5 an e-mail address is redacted", () => {
  const result = new SensitiveDataRedactor().redact("Contact: billing@nimbus-cloud.example");
  assert.deepEqual(result, { text: "Contact: [EMAIL]", counts: { ...zero, EMAIL: 1 } });
});

test("@AC6 text without sensitive data is returned unchanged", () => {
  const redactor = new SensitiveDataRedactor();
  const inputs = [
    "Nimbus Cloud Ltd.\nInvoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR",
    "Rechnung Nr.: SC-2026-1107",
    "Számlaszám: VE-2026-0042",
    "Kelt: 2026. 11. 10.",
    "Összesen: 84 500 Ft",
    "",
  ];
  for (const input of inputs) {
    assert.deepEqual(redactor.redact(input), { text: input, counts: zero });
  }
});

test("@AC7 multiple values on separate lines are all counted and lines are kept", () => {
  const input = "Contact: billing@nimbus-cloud.example\nIBAN: DE89 3704 0044 0532 0130 00\nCC: accounts@example.com";
  const result = new SensitiveDataRedactor().redact(input);
  assert.equal(result.counts.EMAIL, 2);
  assert.equal(result.counts.IBAN, 1);
  assert.equal(result.text.split("\n").length, input.split("\n").length);
  assert.equal(result.text.split("\n").length, 3);
  assert.equal(result.text, "Contact: [EMAIL]\nIBAN: [IBAN]\nCC: [EMAIL]");
});

test("redact gives the same result when called twice on one instance", () => {
  const redactor = new SensitiveDataRedactor();
  const input = "Contact: billing@nimbus-cloud.example, VAT: HU12345678";
  const first = redactor.redact(input);
  const second = redactor.redact(input);
  assert.deepEqual(second, first);
  assert.deepEqual(first, {
    text: "Contact: [EMAIL], VAT: [TAX_ID]",
    counts: { ...zero, EMAIL: 1, TAX_ID: 1 },
  });
});
