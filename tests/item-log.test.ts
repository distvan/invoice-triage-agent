import assert from "node:assert/strict";
import { test } from "node:test";
import { ItemLog } from "../src/item-log.ts";

function line(fileName: string, status: "processed" | "skipped" | "failed", route?: string): string {
  return JSON.stringify({
    fileName,
    status,
    ...(route === undefined ? {} : { route }),
    reasons: [],
    injectionFlagged: false,
    redactions: 0,
    decision: null,
    firstSubmission: null,
  });
}

test("@AC1 a later processed line for the same file replaces the earlier one", () => {
  const content = [
    line("a.pdf", "processed", "auto"),
    line("b.pdf", "processed", "auto"),
    line("a.pdf", "processed", "manual_review"),
  ].join("\n");
  const items = ItemLog.parse(content);
  assert.equal(items.length, 2);
  assert.equal(items[0]?.fileName, "a.pdf");
  assert.equal(items[0]?.route, "manual_review");
  assert.equal(items[1]?.fileName, "b.pdf");
});

test("@AC2 a skipped line does not replace an earlier processed line", () => {
  const content = `${line("a.pdf", "processed", "auto")}\n${line("a.pdf", "skipped")}\n`;
  const items = ItemLog.parse(content);
  assert.equal(items.length, 1);
  assert.equal(items[0]?.fileName, "a.pdf");
  assert.equal(items[0]?.status, "processed");
  assert.equal(items[0]?.route, "auto");
});

test("@AC3 empty lines are ignored", () => {
  const content = `${line("a.pdf", "processed", "auto")}\n\n   \n${line("b.pdf", "processed", "auto")}\n`;
  const items = ItemLog.parse(content);
  assert.equal(items.length, 2);
  assert.equal(items[0]?.fileName, "a.pdf");
  assert.equal(items[1]?.fileName, "b.pdf");
  assert.deepEqual(ItemLog.parse(""), []);
});

test("@AC4 an invalid JSON line is reported with its line number", () => {
  const content = `${line("a.pdf", "processed", "auto")}\n${line("b.pdf", "processed", "auto")}\nnot json\n`;
  assert.throws(() => ItemLog.parse(content), /line 3/);
});

test("@AC4 line numbers count empty lines and ignore Windows line endings", () => {
  const content = `${line("a.pdf", "processed", "auto")}\r\n\r\nnot json\r\n`;
  assert.throws(() => ItemLog.parse(content), /invalid item log: line 3 is not JSON/);
});

test("@AC5 a processed line replaces an earlier skipped line", () => {
  const content = `${line("a.pdf", "skipped")}\n${line("a.pdf", "processed", "pending_approval")}\n`;
  const items = ItemLog.parse(content);
  assert.equal(items.length, 1);
  assert.equal(items[0]?.fileName, "a.pdf");
  assert.equal(items[0]?.status, "processed");
  assert.equal(items[0]?.route, "pending_approval");
});

test("a failed line after a processed line replaces it", () => {
  const content = `${line("a.pdf", "processed", "auto")}\n${line("a.pdf", "failed")}`;
  const items = ItemLog.parse(content);
  assert.equal(items.length, 1);
  assert.equal(items[0]?.status, "failed");
});
