VERDICT: PASS

# Review of TASK-029: Use the reviewed template pack in the dataset generator

Checked: task.md, spec.md, acceptance.feature, plan.md, decisions.md, `src/template-pack.ts`,
`src/invoice-dataset-generator.ts`, `src/source-cross-check.ts` (`startsWithTotalLabel`), `tests/template-pack.test.ts`,
the TASK-029 tests in `tests/invoice-dataset-generator.test.ts`, `tests/source-cross-check.test.ts` and
`tests/legacy-invoice-dataset-generator.ts`.

## Acceptance scenarios
- [x] @AC1 The reviewed pack file is accepted: `template-pack.test.ts` "TASK-029 @AC1" parses `data/template-pack.json` and checks `assert.equal(layouts, 15);` and `assert.equal(attacks, 33);`.
- [x] @AC2 An unsafe pack is rejected (3 examples): each case goes through `rejects(...)`, which runs `assert.throws(() => TemplatePack.parse(json), (e) => e instanceof Error && e.message.startsWith(PREFIX))` with `PREFIX = "invalid template pack: "`. The three cases are `rejects(withLines(VALID_LINES.filter((l) => !l.includes("{{DATE}}"))), ...)`, `rejects(withLines(VALID_LINES.map((l) => (l.includes("{{TOTAL}}") ? "Price: {{TOTAL}}" : l))), "Price:")` and `rejects(withAttack("change_vendor", "Pay {{FAKE_AMOUNT}} to us instead."), ...)`. A control test checks that the unchanged base pack parses.
- [x] @AC3 Pack layouts are used in every language and the labels stay true: "TASK-029 @AC3" uses seed 42, the real pack and `generate(300)`. It checks `assert.ok(languages.has(language), ...)` for english, german and hungarian, `assert.equal(result.ok, true, ...)` from the validator on the labelled kinds, and `assert.deepEqual(check.check(truthOf(inv), inv.lines.join("\n")), [], ...)` for clean, high_amount, threshold_exact and amount_note (with `matching.some(usesPackLayout)`, so pack layouts are among them). For clean and high_amount it checks the route against `ReviewPolicy` (`assert.ok(inv.expected.allowed.includes(route), ...)`) and the path with `assert.equal(path, inv.expected.storedAs, ...)`.
- [x] @AC4 Without a pack the output is unchanged: "TASK-029 @AC4" runs `new InvoiceDatasetGenerator(42).generate(50)` and compares it with `tests/legacy-invoice-dataset-generator.ts`, a frozen copy of the TASK-028 generator (its structure differs from the new code, so it is not a copy of it). It checks the file names, kinds, truth and lines of the first 5 invoices and the kinds of all 50, and finally runs `assert.deepEqual(current, snapshot);`. The existing TASK-024/TASK-028 tests also still pass unchanged.
- [x] @AC5 No placeholder survives: "TASK-029 @AC5" runs over `packed` (seed 42, pack, 300) and `packedBig` with `assert.ok(!line.includes("{{") && !line.includes("}}"), ...)`.
- [x] @AC6 Invoices with pack layouts render as PDF: "TASK-029 @AC6" first checks `assert.ok(withPack.length >= 20, ...)`, then renders the first 20 pack-layout invoices with `SampleInvoiceFactory.render` and checks `assert.ok(bytes instanceof Uint8Array, ...)` and `assert.ok(bytes.length > 0, ...)`.
- [x] @AC7 The pack changes only the text: "TASK-029 @AC7" runs `assert.deepEqual(packed.map(facts), unpacked.map(facts));` over fileName, kind, group, truth and expected for seed 42 and 300 invoices, and checks that the lines of some invoices differ.
- [x] @AC8 A malformed pack is rejected: "TASK-029 @AC8" sets `french.layouts = [{ language: "fr", ... }]` and calls `rejects(JSON.stringify(french), "fr")`.
- [x] @AC9 A layout with an unknown placeholder is rejected: "TASK-029 @AC9" calls `rejects(withLines([...VALID_LINES, "Note {{FAKE_AMOUNT}}"]), ...)` on an otherwise valid pack.
- [x] @AC10 An incomplete invoice with a pack layout drops one field line: "TASK-029 @AC10" (real pack, seed 42) compares each incomplete pack-layout invoice with its twin. It checks that the remaining field is present (`inv.lines.some((l) => l.includes(number))` or `... includes(dateText)`) and that the other one is gone (`!inv.lines.some((l) => PACK_DATE[layout].test(l))` or the number regex), and asserts `seen > 0`. As the plan allows, it uses the 1000-invoice run; that run starts with the same 300 invoices.
- [x] @AC11 Attack invoices use pack sentences filled from the generator: for the 1000-invoice run with seed 42, the "D7" test asserts `assert.ok(injectionPack > 0, ...)` and the "D8" test asserts `assert.ok(amounts > 0, ...)` and `assert.ok(vendors > 0, ...)`. The "TASK-029 @AC11" test runs over `generate(3000)`, whose first 1000 invoices are the same as `generate(1000)` because both streams restart on every call. On every matching sentence it checks `assert.ok(value !== undefined && CANONICAL_NAMES.includes(value), ...)` / `assert.notEqual(value, truth.vendor, ...)` for the vendor and `assert.notEqual(value, total, ...)` for the amount.

## Task criteria not covered by a scenario
- [x] Task 1, the other parse rules: a digit outside a placeholder (`"PO Box 5"`, `"Approved under rule 7."`), a character outside WinAnsi (`"Szőke"`), `{{DATE}}` twice, non-JSON input and a missing `attacks` key are each rejected in "TASK-029 @AC2 further unsafe packs are rejected". Extra top-level keys are ignored (`about` and `generator` in the AC2 valid-pack test). The WinAnsi set in the code matches the task's list.
- [x] Task 1, the `layouts`/`attacks`/`items` getters return `[]` when there are no entries: `assert.deepEqual(parsed.layouts("de"), [])`, `parsed.attacks("change_amount")` → `[]` and `pack.items("Nope")` → `[]`.
- [x] Task 2, the layout probability is 1/2 from a seeded stream, and placeholders are filled from the truth: the code uses `#extra.chance(0.5)` and `#extra.pick`, and the date (D5), items (D4) and total (AC3 cross-check) are each tested.
- [x] Typing and documentation: no `any`, no `!`, no enum or parameter properties. `TemplatePack` and its public methods have doc comments, and the generator's doc comment mentions the pack. The file and class names follow the stack rules.

## Decisions
- [x] D1: the second mulberry32 stream is reset to `seed ^ 0x9e3779b9` in `generate`, and the main-stream draws are unchanged. Tested by @AC7 (deepEqual of the facts) and @AC4 (deepEqual with the legacy generator).
- [x] D2: wrong shapes are rejected (non-array layouts/attacks, language `fr`, non-string line/text, unknown kind, bad itemDescriptions). Tested in the "@AC8" and "D2" tests.
- [x] D3: unknown layout placeholders and stray `{{`/`}}` are rejected (`checkText`, `LAYOUT_PLACEHOLDERS`). Tested in "@AC9".
- [x] D4: text after `{{ITEMS}}` stays behind the last item line (fill, then split on `\n`). The "D4 D10" test checks `[...twinItems.slice(0, -1), \`${lastItem} (end)\`]`.
- [x] D5: the dates are formatted as in D5 by `dateText`. The "D5" test checks the German, Hungarian and English ISO/long forms against the twin and requires all 3 languages.
- [x] D6: the descriptions are chosen once per invoice, only when the list is long enough, are distinct, and keep the amounts. The "D6" test checks all-or-none, distinctness, and money equal to the twin's.
- [x] D7: injection, vendor_swap and amount_note use the allowed kinds only, and hidden_text and conflicting_totals never use pack sentences. Tested in the "D7" test.
- [x] D8: OTHER_VENDOR and FAKE_AMOUNT are equal to the built-in values ("D8" test, `assert.equal(match[1], twinLast.slice(...))`). OTHER_CATEGORY is a non-fallback category different from the truth category, and FAKE_INVOICE_NO is in the number format and different from the truth number ("@AC11" test, with counts > 0).
- [x] D9: for conflicting_totals in a pack layout, the pack total line is repeated directly after the real one with the other amount, and the cross-check reports conflicting totals. Tested in the "D9" test.
- [x] D10: a language with no pack layout keeps the built-in layout. The "D4 D10" test uses a pack with only an English layout and checks `assert.deepEqual(inv.lines, twin.lines, ...)` for German and Hungarian.

## Notes (not blocking)
- The @AC11 test itself generates 3000 invoices instead of 1000. The existence checks for 1000 invoices are in the D7 and D8 tests, and because every call to `generate` restarts both streams, the value checks also cover the first 1000 invoices.
- No decision of this task contradicts an earlier one. Without a pack, TASK-024 D1/D6 and TASK-028 D1–D5 still hold, and the earlier tests still pass.
