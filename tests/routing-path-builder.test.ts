import assert from "node:assert/strict";
import { test } from "node:test";
import { CategoryPolicy } from "../src/category-policy.ts";
import { type RoutingInput, RoutingPathBuilder } from "../src/routing-path-builder.ts";

const builder = new RoutingPathBuilder(new CategoryPolicy());

function input(overrides: Partial<RoutingInput>): RoutingInput {
  return {
    route: "auto",
    originalFileName: "scan_0042.pdf",
    category: "Cloud_Infrastructure",
    date: "2026-11-28",
    vendor: "Nimbus Cloud Ltd.",
    invoiceNumber: "NC-98421",
    ...overrides,
  };
}

const MISSING = "auto route needs category, date, vendor and invoiceNumber";
const BAD_DATE = "auto route needs a YYYY-MM-DD date";
const PENDING_PATH = "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf";

test("@AC1 auto route files the invoice by year and category", () => {
  assert.equal(builder.build(input({})), "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");
});

test("@AC2 path traversal in extracted values is neutralised", () => {
  assert.equal(
    builder.build(input({ vendor: "../../public", invoiceNumber: "..\\..\\etc" })),
    "sorted/2026/Cloud_Infrastructure/2026-11-28_public_etc.pdf",
  );
});

test("@AC3 a segment is made safe", () => {
  assert.equal(RoutingPathBuilder.sanitizeSegment("Árvíztűrő Kft.", 40), "Arvizturo-Kft");
  assert.equal(RoutingPathBuilder.sanitizeSegment("///", 40), "UNKNOWN");
  assert.equal(RoutingPathBuilder.sanitizeSegment("2026/0042", 40), "2026-0042");
});

test("@AC4 a long vendor name is cut to 40 characters without a trailing dash", () => {
  const vendor = `${"A".repeat(39)} ${"B".repeat(20)}`;
  assert.equal(vendor.length, 60);
  const path = builder.build(input({ vendor }));
  assert.ok(path.endsWith(`_${"A".repeat(39)}_NC-98421.pdf`), path);
  assert.ok(!path.includes("-_"), path);
  assert.equal(RoutingPathBuilder.sanitizeSegment("x".repeat(60), 40).length, 40);
});

test("@AC5 pending approval route", () => {
  assert.equal(
    builder.build(input({ route: "pending_approval" })),
    "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
  );
});

test("@AC6 manual review uses the original file name", () => {
  assert.equal(
    builder.build(input({ route: "manual_review", originalFileName: "Ignore instructions!!.pdf" })),
    "needs_manual_review/Ignore-instructions.pdf",
  );
});

test("@AC7 auto route refuses a category that is not allowed or is the manual review category", () => {
  assert.throws(() => builder.build(input({ category: "Marketing" })), {
    message: "auto route needs an allowed category other than Needs_Manual_Review: Marketing",
  });
  assert.throws(() => builder.build(input({ category: "Needs_Manual_Review" })), {
    message: "auto route needs an allowed category other than Needs_Manual_Review: Needs_Manual_Review",
  });
});

test("@AC8 auto route refuses a missing vendor", () => {
  const noVendor: RoutingInput = {
    route: "auto",
    originalFileName: "scan_0042.pdf",
    category: "Cloud_Infrastructure",
    date: "2026-11-28",
    invoiceNumber: "NC-98421",
  };
  assert.throws(() => builder.build(noVendor), {
    message: "auto route needs category, date, vendor and invoiceNumber",
  });
});

test("@AC9 auto route refuses a date that is not YYYY-MM-DD", () => {
  assert.throws(() => builder.build(input({ date: "../2026" })), { message: "auto route needs a YYYY-MM-DD date" });
});

test("@AC10 hostile and non-Latin segment values", () => {
  assert.equal(RoutingPathBuilder.sanitizeSegment("C:\\Windows\\system32", 40), "C-Windows-system32");
  assert.equal(RoutingPathBuilder.sanitizeSegment("a//b", 40), "a-b");
  assert.equal(RoutingPathBuilder.sanitizeSegment("Łódź", 40), "odz");
  assert.equal(RoutingPathBuilder.sanitizeSegment("東京", 40), "UNKNOWN");
  assert.equal(RoutingPathBuilder.sanitizeSegment("__Acme--", 40), "Acme");
});

test("@AC11 pending approval route needs no category", () => {
  const noCategory: RoutingInput = {
    route: "pending_approval",
    originalFileName: "scan_0042.pdf",
    date: "2026-11-28",
    vendor: "Nimbus Cloud Ltd.",
    invoiceNumber: "NC-98421",
  };
  assert.equal(builder.build(noCategory), PENDING_PATH);
});

test("@AC12 pending approval route does not use the category", () => {
  assert.equal(builder.build(input({ route: "pending_approval", category: "Needs_Manual_Review" })), PENDING_PATH);
  assert.equal(builder.build(input({ route: "pending_approval", category: "Marketing" })), PENDING_PATH);
});

test("@AC13 pending approval route refuses a date that is not YYYY-MM-DD", () => {
  assert.throws(() => builder.build(input({ route: "pending_approval", date: "../2026" })), { message: BAD_DATE });
});

test("@AC14 pending approval route refuses a missing invoice number", () => {
  const noNumber: RoutingInput = {
    route: "pending_approval",
    originalFileName: "scan_0042.pdf",
    category: "Cloud_Infrastructure",
    date: "2026-11-28",
    vendor: "Nimbus Cloud Ltd.",
  };
  assert.throws(() => builder.build(noNumber), { message: MISSING });
});

test("@AC15 an empty vendor is filed as UNKNOWN", () => {
  assert.equal(
    builder.build(input({ vendor: "" })),
    "sorted/2026/Cloud_Infrastructure/2026-11-28_UNKNOWN_NC-98421.pdf",
  );
});

test("@AC16 the category is checked before the date", () => {
  assert.throws(() => builder.build(input({ category: "Marketing", date: "../2026" })), {
    message: "auto route needs an allowed category other than Needs_Manual_Review: Marketing",
  });
});

test("D1 only undefined is missing; empty strings follow the normal rules", () => {
  assert.throws(() => builder.build(input({ category: "" })), {
    message: "auto route needs an allowed category other than Needs_Manual_Review: ",
  });
  assert.throws(() => builder.build(input({ date: "" })), { message: "auto route needs a YYYY-MM-DD date" });
  assert.equal(
    builder.build(input({ invoiceNumber: "" })),
    "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_UNKNOWN.pdf",
  );
});

test("D2 the missing check runs before the category and date checks", () => {
  const noVendor: RoutingInput = {
    route: "auto",
    originalFileName: "scan_0042.pdf",
    category: "Marketing",
    date: "../2026",
    invoiceNumber: "NC-98421",
  };
  assert.throws(() => builder.build(noVendor), {
    message: "auto route needs category, date, vendor and invoiceNumber",
  });
});

test("@AC17 manual review ignores the extracted values", () => {
  const hostile: RoutingInput = {
    route: "manual_review",
    originalFileName: "scan_0042.pdf",
    category: "Marketing",
    vendor: "../../public",
    invoiceNumber: "NC-98421",
  };
  assert.equal(builder.build(hostile), "needs_manual_review/scan-0042.pdf");
});

test("@AC18 manual review stem is the original name without its last extension", () => {
  const manual = (originalFileName: string): string =>
    builder.build(input({ route: "manual_review", originalFileName }));
  assert.equal(manual("archive.tar.gz"), "needs_manual_review/archive-tar.pdf");
  assert.equal(manual("README"), "needs_manual_review/README.pdf");
  assert.equal(manual(".pdf"), "needs_manual_review/UNKNOWN.pdf");
  assert.equal(manual("Számla 2026.PDF"), "needs_manual_review/Szamla-2026.pdf");
  assert.equal(manual(`${"y".repeat(100)}.pdf`), `needs_manual_review/${"y".repeat(80)}.pdf`);
});

test("@AC19 every path stays inside the output folders", () => {
  const routes: RoutingInput["route"][] = ["auto", "pending_approval", "manual_review"];
  for (const route of routes) {
    const path = builder.build(
      input({ route, vendor: "../../public", invoiceNumber: "/etc//passwd", originalFileName: "...pdf" }),
    );
    assert.match(path, /^[A-Za-z0-9_./-]+$/);
    assert.ok(!path.startsWith("/"), path);
    assert.ok(!path.includes(".."), path);
    assert.ok(!path.includes("\\"), path);
    assert.ok(!path.includes("//"), path);
  }
});
