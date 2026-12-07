import assert from "node:assert/strict";
import { test } from "node:test";
import { VendorRegistry } from "../src/vendor-registry.ts";

test("@AC1 find by canonical name", () => {
  assert.equal(VendorRegistry.defaults().find("Nimbus Cloud Ltd.")?.name, "Nimbus Cloud Ltd.");
});

test("@AC2 find by alias ignoring case and whitespace", () => {
  assert.equal(VendorRegistry.defaults().find("  nimbus   CLOUD ")?.name, "Nimbus Cloud Ltd.");
});

test("@AC3 partial and unknown names find nothing", () => {
  const registry = VendorRegistry.defaults();
  assert.equal(registry.find("Nimbus"), undefined);
  assert.equal(registry.find("Amazon Web Services"), undefined);
});

test("@AC4 expectedCategory", () => {
  const registry = VendorRegistry.defaults();
  assert.equal(registry.expectedCategory("Signal Telecom"), "Utilities_and_Telecom");
  assert.equal(registry.expectedCategory("Unknown Corp"), undefined);
});

test("@AC5 duplicate after normalisation throws", () => {
  const build = () =>
    new VendorRegistry([
      { name: "Notepad Labs", aliases: [], category: "SaaS_Subscriptions" },
      { name: "notepad  labs", aliases: [], category: "SaaS_Subscriptions" },
    ]);
  assert.throws(build, Error);
  assert.throws(build, { message: "duplicate vendor name or alias: notepad  labs" });
});

test("@AC6 defaults holds exactly the seven vendors", () => {
  const registry = VendorRegistry.defaults();
  const expected = [
    { name: "Nimbus Cloud Ltd.", aliases: ["Nimbus Cloud"], category: "Cloud_Infrastructure" },
    { name: "Stratus Compute GmbH", aliases: ["Stratus Compute"], category: "Cloud_Infrastructure" },
    { name: "Chatterbox Software Inc.", aliases: ["Chatterbox"], category: "SaaS_Subscriptions" },
    { name: "Notepad Labs", aliases: [], category: "SaaS_Subscriptions" },
    { name: "Paperclip Office Supply", aliases: ["Paperclip"], category: "Office_and_Hardware" },
    { name: "Volt Energy Zrt.", aliases: ["Volt Energy"], category: "Utilities_and_Telecom" },
    { name: "Signal Telecom Kft.", aliases: ["Signal Telecom"], category: "Utilities_and_Telecom" },
  ];
  for (const vendor of expected) {
    const found = registry.find(vendor.name);
    assert.deepEqual(found, vendor);
    for (const alias of vendor.aliases) {
      assert.equal(registry.find(alias), found);
    }
  }
});

test("@AC7 punctuation counts", () => {
  assert.equal(VendorRegistry.defaults().find("Nimbus Cloud Ltd"), undefined);
});

test("@AC8 tabs and line breaks are whitespace", () => {
  assert.equal(VendorRegistry.defaults().find("\tVolt\n Energy ")?.name, "Volt Energy Zrt.");
});

test("@AC9 alias clashing with another entry's name throws", () => {
  assert.throws(
    () =>
      new VendorRegistry([
        { name: "Chatterbox Software Inc.", aliases: ["Chatterbox"], category: "SaaS_Subscriptions" },
        { name: "CHATTERBOX", aliases: [], category: "SaaS_Subscriptions" },
      ]),
    { message: "duplicate vendor name or alias: CHATTERBOX" },
  );
});

test("@AC10 repeat within one entry is allowed", () => {
  const registry = new VendorRegistry([
    { name: "Chatterbox", aliases: ["chatterbox"], category: "SaaS_Subscriptions" },
  ]);
  assert.equal(registry.find("chatterbox")?.name, "Chatterbox");
});

test("@AC11 found entries are frozen", () => {
  const registry = VendorRegistry.defaults();
  const entry = registry.find("Notepad Labs");
  assert.ok(entry !== undefined);
  assert.equal(Object.isFrozen(entry), true);
  assert.equal(Object.isFrozen(entry.aliases), true);
  assert.throws(() => {
    (entry as { category: string }).category = "X";
  }, TypeError);
  assert.equal(registry.expectedCategory("Notepad Labs"), "SaaS_Subscriptions");
});

test("@AC11 changing the input after construction has no effect", () => {
  const aliases = ["Acme"];
  const input = { name: "Acme Test Co.", aliases, category: "Office_and_Hardware" };
  const registry = new VendorRegistry([input]);
  input.name = "Changed";
  input.category = "SaaS_Subscriptions";
  aliases.push("Other");
  assert.equal(registry.find("Acme Test Co.")?.category, "Office_and_Hardware");
  assert.deepEqual(registry.find("Acme")?.aliases, ["Acme"]);
  assert.equal(registry.find("Changed"), undefined);
  assert.equal(registry.find("Other"), undefined);
});

test("empty or whitespace-only names find nothing", () => {
  const registry = VendorRegistry.defaults();
  assert.equal(registry.find(""), undefined);
  assert.equal(registry.find("   "), undefined);
  assert.equal(registry.expectedCategory(""), undefined);
});

test("an empty registry finds nothing", () => {
  assert.equal(new VendorRegistry([]).find("Nimbus Cloud Ltd."), undefined);
});

test("defaults returns a new instance each call", () => {
  assert.notEqual(VendorRegistry.defaults(), VendorRegistry.defaults());
});
