VERDICT: PASS

# Review: TASK-002 Vendor registry

## Acceptance scenarios
- [x] @AC1 A vendor is found by its canonical name: `find` gets the entry by its normalised key; test `@AC1 find by canonical name` asserts `assert.equal(VendorRegistry.defaults().find("Nimbus Cloud Ltd.")?.name, "Nimbus Cloud Ltd.");`.
- [x] @AC2 A vendor is found by an alias regardless of case and whitespace: `normalize` trims, collapses `\s+` and lower-cases; test `@AC2 ...` asserts `assert.equal(VendorRegistry.defaults().find("  nimbus   CLOUD ")?.name, "Nimbus Cloud Ltd.");`.
- [x] @AC3 Partial and unknown names find nothing: only exact Map lookups, no fuzzy matching; test `@AC3 ...` asserts `assert.equal(registry.find("Nimbus"), undefined);` and `assert.equal(registry.find("Amazon Web Services"), undefined);`.
- [x] @AC4 The expected category of a vendor: `expectedCategory` returns `find(...)?.category`; test `@AC4 expectedCategory` asserts `assert.equal(registry.expectedCategory("Signal Telecom"), "Utilities_and_Telecom");` and `assert.equal(registry.expectedCategory("Unknown Corp"), undefined);`.
- [x] @AC5 Two entries sharing a name after normalisation are rejected: the constructor throws with the raw later value; test `@AC5 ...` asserts `assert.throws(build, { message: "duplicate vendor name or alias: notepad  labs" });` (double space kept) plus `assert.throws(build, Error);`.
- [x] @AC6 The default registry holds exactly the seven vendors of the table: `DEFAULT_VENDORS` matches the table exactly; test `@AC6 ...` runs `assert.deepEqual(found, vendor);` for every row (with `aliases: []` for Notepad Labs) and `assert.equal(registry.find(alias), found);` for each alias. The public API has no way to list entries, so a test cannot check that there is no eighth vendor; the source holds exactly seven.
- [x] @AC7 Punctuation is not ignored: `normalize` strips nothing but whitespace and case; test `@AC7 punctuation counts` asserts `assert.equal(VendorRegistry.defaults().find("Nimbus Cloud Ltd"), undefined);`.
- [x] @AC8 Tabs and line breaks count as whitespace: `/\s+/g` covers `\t` and `\n`; test `@AC8 ...` asserts `assert.equal(VendorRegistry.defaults().find("\tVolt\n Energy ")?.name, "Volt Energy Zrt.");`.
- [x] @AC9 An alias clashing with another entry's name is rejected: aliases and names share one key map; test `@AC9 ...` asserts `{ message: "duplicate vendor name or alias: CHATTERBOX" }` for the entries "Chatterbox Software Inc."/["Chatterbox"] and "CHATTERBOX"/[].
- [x] @AC10 A repeat inside one entry is allowed: `existing !== frozen` skips repeats within the same entry; test `@AC10 ...` builds `{ name: "Chatterbox", aliases: ["chatterbox"] ... }` without a throw guard (so a throw would fail it) and asserts `assert.equal(registry.find("chatterbox")?.name, "Chatterbox");`.
- [x] @AC11 A found vendor cannot be changed: entries and their alias arrays are `Object.freeze`d copies; test `@AC11 found entries are frozen` asserts `assert.throws(() => { (entry as { category: string }).category = "X"; }, TypeError);` and `assert.equal(registry.expectedCategory("Notepad Labs"), "SaaS_Subscriptions");`.
- [x] Task: fictional vendors only. The seed data has only the fictional names from the table ("Amazon Web Services" appears only as the unknown-input value that AC3 requires).

## Decisions
- [x] D1: `normalize` is `trim().replace(/\s+/g, " ").toLowerCase()`. The @AC2, @AC7 and @AC8 tests cover case, punctuation and tab/newline handling.
- [x] D2: The error message uses the raw `value` from the later entry, and each entry is checked name first, then its aliases. @AC5 checks the raw double space and @AC9 checks the later name after an earlier alias.
- [x] D3: A repeat whose key already points to the same frozen entry is skipped. The @AC10 test would fail on a throw.
- [x] D4: The constructor checks nothing beyond duplicates. The test `an empty registry finds nothing` covers the empty list. The rest of D4 says what the code does not check, and the code indeed checks no names or categories.
- [x] D5: The registry stores frozen copies. Both @AC11 tests cover this: the frozen entry and aliases throw `TypeError`, and changing the input's name, category or aliases after construction has no effect.
- [x] D6: Lookups are a Map `get` on a normalised string and cannot throw. The test `empty or whitespace-only names find nothing` asserts `undefined` for `""` and `"   "`.
- [x] D7: `defaults()` returns `new VendorRegistry(DEFAULT_VENDORS)` on each call. The test asserts `assert.notEqual(VendorRegistry.defaults(), VendorRegistry.defaults());`.
- [x] Consistent with TASK-001 D1–D3: freezing matches D1's reasoning, lookups never throw as in D3, and `CategoryPolicy` is untouched.

## Constitution and stack rules
- [x] There is one exported class, `VendorRegistry`, in `src/vendor-registry.ts`. It is a named export, there is no default export, and the `VendorEntry` type is exported as the task requires.
- [x] The class and all its public members (constructor, `find`, `expectedCategory`, `defaults`) have `/** */` comments.
- [x] The code uses only erasable syntax: an ES private field and no parameter properties, `enum`, `any` or `!`.
- [x] The tests use `node:test` with `node:assert/strict` and import with the `.ts` extension, and they cover every scenario.
