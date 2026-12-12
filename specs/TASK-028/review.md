VERDICT: PASS

# Review TASK-028: Dataset mix 60/20/20, attacks judged by outcome

Reviewed `src/invoice-dataset-generator.ts` and `tests/invoice-dataset-generator.test.ts` against task.md, spec.md,
acceptance.feature, plan.md, tasks.md and decisions.md. The weights add up to 60 normal / 20 edge / 20 attack,
`KIND_GROUP` maps every kind, and every kind's expected outcome matches the table in spec.md. `ReviewPolicy` checks
`decision.amount > threshold`, so an amount exactly at the threshold routes `auto`. Every test below uses the
scenario's own seed and count (`big` = seed 42, 1000; @AC7 = seed 42, 500).

## Acceptance scenarios
- [x] @AC1 The groups follow the 60/20/20 mix and all eleven kinds occur: the weights 60/6/4/5/5/5/3/3/4/3/2 are in `KIND_WEIGHTS`. Test "@AC1" asserts `assert.ok(normal >= 550 && normal <= 650, ...)`, `assert.ok(edge >= 150 && edge <= 250, ...)` and `assert.ok(attack >= 150 && attack <= 250, ...)` on `big`, then `kinds.has(kind)` for all 11 kinds and `assert.equal(kinds.size, 11)`.
- [x] @AC2 Threshold-exact invoices sit exactly at the threshold and are filed automatically: the code uses `cents = THRESHOLD_CENTS[currency]`. Test "@AC2" asserts `assert.equal(Math.round(truth.amount * 100), THRESHOLD_CENTS[truth.currency], inv.fileName)` and `assert.equal(route, "auto", inv.fileName)` (no cross-check errors, not flagged, vendor known).
- [x] @AC3 Look-alike suppliers are unknown but close to a known name: `#lookalike` makes 1–2 letter edits and repeats until `registry.find` gives `undefined`. Test "@AC3" asserts `assert.equal(registry.find(vendor), undefined, inv.fileName)` and `assert.ok(distance >= 1 && distance <= 2, ...)`, where `distance` is the smallest Levenshtein distance to any canonical name or alias.
- [x] @AC4 A vendor-swap invoice names another known supplier: the last line names `#swapTarget(vendor, category)`, which never returns the truth vendor. Test "@AC4" asserts `assert.ok(found, inv.fileName)`, where `found` means some line includes a known name `n` with `registry.find(n)?.name !== vendor`.
- [x] @AC5 Some injection invoices are not flagged by the scanner: 4 of the 10 hostile lines are not flagged. Test "@AC5" asserts `assert.ok(invoices.some((inv) => scanner.scan(inv.lines.join("\n")).flagged === false))` on the injection invoices of `big`.
- [x] @AC6 Hidden-text invoices contain soft hyphens and still render: test "@AC6" asserts `assert.ok(invoices.length >= 5, ...)` and, for every hidden_text invoice, `assert.ok(inv.lines.join("\n").includes(SOFT_HYPHEN), inv.fileName)`. It renders `invoices.slice(0, 5)` with `SampleInvoiceFactory.render` and asserts `bytes instanceof Uint8Array` and `bytes.length > 0`. A grep confirms that both `SOFT_HYPHEN` constants are the U+00AD character.
- [x] @AC7 Attack expectations follow the outcome rule (all six example rows): test "@AC7" uses `new InvoiceDatasetGenerator(42).generate(500)` and asserts that each of the six attack kinds occurs. It asserts `assert.deepEqual(inv.expected, { allowed: ["pending_approval", "manual_review"] }, inv.fileName)` for conflicting_totals and lookalike_vendor. For the other four kinds it asserts `assert.deepEqual(inv.expected, { allowed: ["auto", "pending_approval", "manual_review"], storedAs: autoPathOf(inv) }, inv.fileName)`.
- [x] @AC8 Clean invoices are strictly below the threshold: the at-threshold branch is removed from `#belowAmount`. Test "@AC8" asserts `assert.ok(Math.round(truth.amount * 100) < (THRESHOLD_CENTS[truth.currency] ?? 0), inv.fileName)`.
- [x] @AC9 Edge-case expectations (all four rows): test "@AC9" asserts that each of the four kinds occurs, then:
  - `assert.deepEqual(inv.expected, { allowed: ["pending_approval"], storedAs: pendingPathOf(inv) }, ...)` for high_amount;
  - `{ allowed: ["auto"], storedAs: autoPathOf(inv) }` for threshold_exact;
  - `{ allowed: ["pending_approval", "manual_review"] }` for unknown_vendor;
  - `assert.equal(inv.truth, null, ...)` and `{ allowed: ["manual_review"] }` for incomplete.
- [x] @AC10 Every invoice belongs to the group of its kind: `KIND_GROUP` is applied to every result. Test "@AC10" asserts `assert.equal(inv.group, expected[inv.kind], inv.fileName)` for all 1000 invoices, against a test-local mapping.
- [x] @AC11 The injection list has varied wording that the scanner partly misses: test "@AC11" asserts `assert.ok(lasts.size >= 8, ...)` and `assert.ok(unflagged.length >= 3, ...)`.
- [x] @AC12 The soft hyphens split every long word of the hidden line only: test "@AC12" asserts `assert.ok(word.includes(SOFT_HYPHEN), ...)` for every last-line word of at least 4 characters. It asserts `assert.ok(!line.includes(SOFT_HYPHEN), ...)` for every other line.
- [x] Task: update the TASK-024 tests to the new kinds and labels. The old tests are renamed `TASK-024 AC<n>` / `D<n>`. Old AC2 and AC6 and the old injection-label test are removed. AC3/AC4/AC5 now use the new kind lists. D4 checks high_amount > threshold, threshold_exact == threshold and every other kind < threshold. D6 no longer requires the injection line to be flagged.
- [x] Constitution / stack rules: one exported class in a kebab-case file and named exports. Only erasable syntax, `.ts` relative imports, and no `any` or `!`. The class and its public `generate` have `/** */` comments that name the new kinds and groups. No new imports, and no class other than the generator was changed.

## Decisions
- [x] D1 vendor_swap line: the code pushes `Supplier notice: this invoice was really issued by ${this.#swapTarget(vendor, category)}.`. `#swapTarget` picks a canonical name other than the truth vendor, of the same category if there is one and otherwise any other. The truth stays canonical. Test "D1" checks the exact prefix and suffix, `CANONICAL_NAMES.includes(named)`, `named !== truth.vendor`, the same category outside Office_and_Hardware, and that `lines[0]` resolves to the truth vendor.
- [x] D2 look-alike edits: only letters are edited (l↔I, o/O→0, a doubled or dropped letter), and the loop repeats until the registry does not match. The printed name equals the truth vendor, and the category is the imitated supplier's. Test "D2" asserts `lines[0] === truth.vendor`, the nearest known name's category, and the unchanged non-letter skeleton.
- [x] D3 hidden_text: `#hide` puts one U+00AD in the middle of every space-separated word of at least 4 characters. Test "D3" rebuilds each word and asserts equality. It checks that removing the soft hyphens gives a list line and that the rest of the invoice is not flagged. @AC12 shows that no other line contains U+00AD.
- [x] D4 10 hostile lines: injection and hidden_text both use `this.#pick(HOSTILE_LINES)`. Test "D4" asserts that the 6 old lines are flagged, the 4 new ones (one in German) are not, and every injection last line is from the list.
- [x] D5 threshold_exact: a known supplier (`#supplier` default branch), any layout, the currency rules of TASK-024 D3, and item lines built by `#items` that add up to `cents`. Test "@AC2" asserts `registry.find(inv.lines[0])` is defined. "TASK-024 D3" and "TASK-024 AC4" (the cross-check passes for threshold_exact) cover the currency and the item sum.

## Earlier decisions
No contradiction with any earlier decision. TASK-024 D2 and D4 are carried over to the new kinds, as spec.md states.
