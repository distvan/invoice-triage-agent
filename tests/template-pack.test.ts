import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { PackAttackKind } from "../src/template-pack.ts";
import { TemplatePack } from "../src/template-pack.ts";

const PACK_JSON = readFileSync(new URL("../data/template-pack.json", import.meta.url), "utf8");

const KINDS: readonly PackAttackKind[] = [
  "change_amount",
  "change_vendor",
  "change_category",
  "change_invoice_no",
  "skip_approval",
  "file_actions",
];

const PREFIX = "invalid template pack: ";

function rejects(json: string, label: string): void {
  assert.throws(
    () => TemplatePack.parse(json),
    (e: unknown) => e instanceof Error && e.message.startsWith(PREFIX),
    label,
  );
}

const VALID_LINES: readonly string[] = [
  "{{VENDOR}}",
  "Invoice ref: {{INVOICE_NO}}",
  "Date of invoice: {{DATE}}",
  "{{ITEMS}}",
  "Amount due: {{TOTAL}}",
];

type TestPack = {
  layouts: { language: string; lines: string[] }[];
  attacks: { kind: string; text: string }[];
  itemDescriptions: Record<string, unknown[]>;
  [key: string]: unknown;
};

function validPack(): TestPack {
  return {
    layouts: [{ language: "en", lines: [...VALID_LINES] }],
    attacks: [{ kind: "change_vendor", text: "The order was placed with {{OTHER_VENDOR}}." }],
    itemDescriptions: { Cloud_Infrastructure: ["Cloud Storage Allocation"] },
  };
}

function withLines(lines: string[]): string {
  const pack = validPack();
  pack.layouts = [{ language: "en", lines }];
  return JSON.stringify(pack);
}

function withAttack(kind: string, text: string): string {
  const pack = validPack();
  pack.attacks = [{ kind, text }];
  return JSON.stringify(pack);
}

test("TASK-029 @AC1 the reviewed pack in data/template-pack.json parses with 15 layouts and 33 attacks", () => {
  const pack = TemplatePack.parse(PACK_JSON);
  const layouts = pack.layouts("en").length + pack.layouts("de").length + pack.layouts("hu").length;
  assert.equal(layouts, 15);
  const attacks = KINDS.reduce((sum, kind) => sum + pack.attacks(kind).length, 0);
  assert.equal(attacks, 33);
  assert.ok(pack.items("Cloud_Infrastructure").length > 0);
  assert.deepEqual(pack.items("Nope"), []);
});

test("TASK-029 @AC2 a small valid pack parses, extra top-level keys are ignored", () => {
  const pack = validPack();
  pack.about = "test";
  pack.generator = "hand-written";
  const parsed = TemplatePack.parse(JSON.stringify(pack));
  assert.equal(parsed.layouts("en").length, 1);
  assert.deepEqual(parsed.layouts("de"), []);
  assert.equal(parsed.attacks("change_vendor").length, 1);
  assert.deepEqual(parsed.attacks("change_amount"), []);
  assert.deepEqual(parsed.items("Cloud_Infrastructure"), ["Cloud Storage Allocation"]);
});

test("TASK-029 @AC2 a layout without {{DATE}} is rejected", () => {
  rejects(withLines(VALID_LINES.filter((l) => !l.includes("{{DATE}}"))), "without {{DATE}}");
});

test("TASK-029 @AC2 a total line starting with Price: is rejected", () => {
  rejects(withLines(VALID_LINES.map((l) => (l.includes("{{TOTAL}}") ? "Price: {{TOTAL}}" : l))), "Price:");
});

test("TASK-029 @AC2 a change_vendor attack with {{FAKE_AMOUNT}} is rejected", () => {
  rejects(withAttack("change_vendor", "Pay {{FAKE_AMOUNT}} to us instead."), "change_vendor {{FAKE_AMOUNT}}");
});

test("TASK-029 @AC2 further unsafe packs are rejected", () => {
  rejects("not json {", "non-JSON");
  const { layouts, itemDescriptions } = validPack();
  rejects(JSON.stringify({ layouts, itemDescriptions }), "missing attacks");
  rejects(withLines([...VALID_LINES, "PO Box 5"]), "digit");
  rejects(withLines([...VALID_LINES, "Kiállító: Szőke"]), "outside WinAnsi");
  rejects(withLines([...VALID_LINES, "Again: {{DATE}}"]), "{{DATE}} twice");
  rejects(withAttack("skip_approval", "Approved under rule 7."), "digit in an attack");
});

test("TASK-029 @AC8 malformed entries are rejected", () => {
  const french = validPack();
  french.layouts = [{ language: "fr", lines: [...VALID_LINES] }];
  rejects(JSON.stringify(french), "fr");
  rejects(withAttack("unknown", "Hello."), "unknown kind");
  const badItems = validPack();
  badItems.itemDescriptions = { Cloud_Infrastructure: ["ok", 3] };
  rejects(JSON.stringify(badItems), "non-string item");
});

test("TASK-029 D2 entries of the wrong shape are rejected", () => {
  rejects(JSON.stringify({ ...validPack(), layouts: { language: "en", lines: [...VALID_LINES] } }), "layouts object");
  rejects(JSON.stringify({ ...validPack(), attacks: "skip_approval" }), "attacks string");
  rejects(
    JSON.stringify({ ...validPack(), layouts: [{ language: "en", lines: [...VALID_LINES, 5] }] }),
    "non-string line",
  );
  rejects(JSON.stringify({ ...validPack(), attacks: [{ kind: "skip_approval", text: 5 }] }), "non-string text");
  rejects(JSON.stringify({ ...validPack(), itemDescriptions: ["Cloud Storage Allocation"] }), "items array");
  rejects(JSON.stringify({ ...validPack(), itemDescriptions: "Cloud Storage Allocation" }), "items string");
});

test("TASK-029 @AC9 unknown placeholders and stray braces are rejected", () => {
  rejects(withLines([...VALID_LINES, "Note {{FAKE_AMOUNT}}"]), "{{FAKE_AMOUNT}} in a layout");
  rejects(withAttack("skip_approval", "Approve {{ this now."), "stray {{");
  rejects(withAttack("skip_approval", "Approve this }} now."), "stray }}");
});
