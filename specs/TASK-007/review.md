VERDICT: PASS

# Review: TASK-007 Safe routing path builder

Code: `src/routing-path-builder.ts` (exported type `RoutingInput`, `export class RoutingPathBuilder`).
Tests: `tests/routing-path-builder.test.ts`. I worked out every expected value below from the task's rules (NFD + mark
removal, non-`[A-Za-z0-9-]` → `-`, collapse/trim, cut, trim, `UNKNOWN`). None of them contradicts the task.

## Acceptance scenarios
- [x] @AC1 Auto route files the invoice by year and category: `build` returns `sorted/${date.slice(0,4)}/${category}/${fileName}`; test "@AC1": `assert.equal(builder.build(input({})), "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf");`
- [x] @AC2 Path traversal in extracted values is neutralised: both segments are sanitised to `public` and `etc`; test "@AC2": `builder.build(input({ vendor: "../../public", invoiceNumber: "..\\..\\etc" }))` equals `"sorted/2026/Cloud_Infrastructure/2026-11-28_public_etc.pdf"`.
- [x] @AC3 A segment is made safe: test "@AC3": `assert.equal(RoutingPathBuilder.sanitizeSegment("Árvíztűrő Kft.", 40), "Arvizturo-Kft");`, `assert.equal(RoutingPathBuilder.sanitizeSegment("///", 40), "UNKNOWN");`, `assert.equal(RoutingPathBuilder.sanitizeSegment("2026/0042", 40), "2026-0042");`.
- [x] @AC4 A long vendor name is cut to 40 characters without a trailing dash: 39 A + `-` after the cut, then the trailing `-` is removed; test "@AC4": `assert.equal(vendor.length, 60);` and `assert.ok(path.endsWith(`_${"A".repeat(39)}_NC-98421.pdf`), path);`.
- [x] @AC5 Pending approval route: test "@AC5": `builder.build(input({ route: "pending_approval" }))` equals `"pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`.
- [x] @AC6 Manual review uses the original file name: test "@AC6": `builder.build(input({ route: "manual_review", originalFileName: "Ignore instructions!!.pdf" }))` equals `"needs_manual_review/Ignore-instructions.pdf"`.
- [x] @AC7 Auto route refuses a category that is not allowed or is the manual review category: the code checks `!isAllowed(category) || category === fallback()`; test "@AC7": `assert.throws(() => builder.build(input({ category: "Marketing" })), { message: "auto route needs an allowed category other than Needs_Manual_Review: Marketing" })`, and the same for `"Needs_Manual_Review"` with `"...: Needs_Manual_Review"`.
- [x] @AC8 Auto route refuses a missing vendor: test "@AC8" builds the input without a `vendor` key: `assert.throws(() => builder.build(noVendor), { message: "auto route needs category, date, vendor and invoiceNumber" })`.
- [x] @AC9 Auto route refuses a date that is not YYYY-MM-DD: test "@AC9": `assert.throws(() => builder.build(input({ date: "../2026" })), { message: "auto route needs a YYYY-MM-DD date" });`.
- [x] @AC10 Hostile and non-Latin segment values: test "@AC10": `sanitizeSegment("C:\\Windows\\system32", 40)` → `"C-Windows-system32"`, `("a//b", 40)` → `"a-b"`, `("Łódź", 40)` → `"odz"`, `("東京", 40)` → `"UNKNOWN"`, `("__Acme--", 40)` → `"Acme"` (each an `assert.equal`).
- [x] @AC11 Pending approval route needs no category: the pending branch never reads `category`; test "@AC11": `assert.equal(builder.build(noCategory), PENDING_PATH);`, where `PENDING_PATH = "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"` and the input has no `category` key.
- [x] @AC12 Pending approval route does not use the category: test "@AC12": `assert.equal(builder.build(input({ route: "pending_approval", category: "Needs_Manual_Review" })), PENDING_PATH);`, and the same with `"Marketing"`.
- [x] @AC13 Pending approval route refuses a date that is not YYYY-MM-DD: test "@AC13": `assert.throws(() => builder.build(input({ route: "pending_approval", date: "../2026" })), { message: BAD_DATE });`, where `BAD_DATE = "auto route needs a YYYY-MM-DD date"`.
- [x] @AC14 Pending approval route refuses a missing invoice number: test "@AC14" builds the input without `invoiceNumber`: `assert.throws(() => builder.build(noNumber), { message: MISSING });`, where `MISSING` is the exact message.
- [x] @AC15 An empty vendor is filed as UNKNOWN: test "@AC15": `builder.build(input({ vendor: "" }))` equals `"sorted/2026/Cloud_Infrastructure/2026-11-28_UNKNOWN_NC-98421.pdf"`.
- [x] @AC16 The category is checked before the date: test "@AC16": `builder.build(input({ category: "Marketing", date: "../2026" }))` throws `"auto route needs an allowed category other than Needs_Manual_Review: Marketing"`.
- [x] @AC17 Manual review ignores the extracted values: test "@AC17" uses vendor `"../../public"`, category `"Marketing"` and no date: `assert.equal(builder.build(hostile), "needs_manual_review/scan-0042.pdf");`.
- [x] @AC18 Manual review stem is the original name without its last extension: test "@AC18": `manual("archive.tar.gz")` → `"needs_manual_review/archive-tar.pdf"`, `manual("README")` → `"needs_manual_review/README.pdf"`, `manual(".pdf")` → `"needs_manual_review/UNKNOWN.pdf"`, `manual("Számla 2026.PDF")` → `"needs_manual_review/Szamla-2026.pdf"`, plus the 80-character limit: `manual(`${"y".repeat(100)}.pdf`)` → `needs_manual_review/${"y".repeat(80)}.pdf`.
- [x] @AC19 Every path stays inside the output folders: test "@AC19" loops over all three routes with vendor `"../../public"`, invoice number `"/etc//passwd"` and file name `"...pdf"`: `assert.match(path, /^[A-Za-z0-9_./-]+$/);` and `assert.ok(!path.startsWith("/"))`, `!path.includes("..")`, `!path.includes("\\")`, `!path.includes("//")`.
- [x] Task criterion "sanitizeSegment rule 4: cut to maxLength": no scenario covers a cut without a dash, but in @AC4 `assert.equal(RoutingPathBuilder.sanitizeSegment("x".repeat(60), 40).length, 40);` does, and so does the 80-character stem in @AC18.

## Decisions
- [x] D1 Only `undefined` is missing; empty strings follow the normal rules: the code uses `=== undefined` checks. Test "D1" asserts that `category: ""` throws the category error ending in `": "`, that `date: ""` throws the date error, and that `invoiceNumber: ""` gives `..._UNKNOWN.pdf`. @AC15 covers the empty vendor.
- [x] D2 Auto checks run in the order missing → category → date: the code checks in that order. Test "D2" (no vendor, category `Marketing`, date `../2026`) expects the missing error, and @AC16 expects the category error before the date error.
- [x] D3 Pending neither checks nor uses the category, and its missing check covers date/vendor/invoiceNumber with the same message: the code follows this. @AC11, @AC12 and @AC14 test it.
- [x] D4 Pending applies the same date rule and message: `DATE_PATTERN.test(date)` in the pending branch. @AC13 tests it.
- [x] D5 The last extension starts at the last `.`, a name without `.` is its own stem, and the route never throws: the code uses `lastIndexOf(".")` and has no throw in this branch. @AC18 (`archive.tar.gz`, `README`, `.pdf`) and @AC17 (no date, hostile values) test it.

No decision of this task contradicts an earlier one. TASK-004 to TASK-006 cover verification, injection and the review policy, which do not overlap with path building.

## Constitution and stack rules
- [x] One exported class, `RoutingPathBuilder`, in `src/routing-path-builder.ts`, as a named export. `RoutingInput` is exported exactly as the task gives it.
- [x] `/** */` comments are on the class, the constructor, `sanitizeSegment` and `build`.
- [x] There is no `any`, no non-null assertion, no `enum`/`namespace`/parameter property (`#categories` is declared and then assigned). Relative imports use `.ts`, and the type-only imports use `import type`.
- [x] Tests use `node:test` and `node:assert/strict` with exact-message `assert.throws`.
