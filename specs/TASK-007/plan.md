# Plan: TASK-007 Safe routing path builder

## Files
- Create `src/routing-path-builder.ts`: exported type `RoutingInput` and `export class RoutingPathBuilder` (named
  exports, no default export).
- Create `tests/routing-path-builder.test.ts`: `node:test` unit tests.
- Nothing else changes (existing `src/` files untouched; configuration files are protected).

## Design (`src/routing-path-builder.ts`)

```ts
import type { CategoryPolicy } from "./category-policy.ts";
import type { ReviewRoute } from "./review-policy.ts";

export type RoutingInput = {
  route: ReviewRoute;
  originalFileName: string;
  category?: string; date?: string; vendor?: string; invoiceNumber?: string;
};

/** Builds a safe, relative target path for a routed invoice from its route and extracted values. */
export class RoutingPathBuilder {
  readonly #categories: CategoryPolicy;
  /** Creates a builder that checks auto-route categories against the given policy. */
  constructor(categories: CategoryPolicy)
  /** Makes one path segment safe: ASCII letters, digits and single inner dashes, at most maxLength, or "UNKNOWN". */
  static sanitizeSegment(value: string, maxLength: number): string
  /** Returns the relative target path (with "/" separators) for the input's route; throws on unusable auto/pending values. */
  build(input: RoutingInput): string
}
```

- Both imports are type-only (`import type`). Declare `#categories` and assign it in the constructor (no parameter
  properties).
- Module constants: `MISSING = "auto route needs category, date, vendor and invoiceNumber"`,
  `BAD_DATE = "auto route needs a YYYY-MM-DD date"`, `DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/`,
  `SEGMENT_MAX = 40`, `STEM_MAX = 80`.

### `sanitizeSegment(value, maxLength)`
1. `value.normalize("NFD").replace(/\p{M}/gu, "")` (removes combining marks).
2. `.replace(/[^A-Za-z0-9]+/gu, "-")`: every run of characters other than `A-Z a-z 0-9` (dashes included) becomes one
   `-` (rules 2 and 3 in one step; the `u` flag keeps an astral character one character).
3. `.replace(/^-+|-+$/g, "")`.
4. `.slice(0, maxLength)` then `.replace(/-+$/, "")`.
5. Return `"UNKNOWN"` when the result is `""`, else the result.

### `build(input)`
Destructure `const { route, originalFileName, category, date, vendor, invoiceNumber } = input;`.
- `route === "manual_review"` (D5, never throws): `const dot = originalFileName.lastIndexOf(".");`
  `stem = dot === -1 ? originalFileName : originalFileName.slice(0, dot);`
  return `` `needs_manual_review/${RoutingPathBuilder.sanitizeSegment(stem, STEM_MAX)}.pdf` ``.
- `route === "pending_approval"` (D3, D4): if `date`, `vendor` or `invoiceNumber` is `undefined` → `throw new Error(MISSING)`;
  `!DATE_PATTERN.test(date)` → `throw new Error(BAD_DATE)`; return `` `pending_approval/${fileName}` ``. `category` is not read.
- otherwise (`"auto"`), in this order (D2):
  1. any of `category`, `date`, `vendor`, `invoiceNumber` is `undefined` → `throw new Error(MISSING)` (only `undefined`
     is missing, D1);
  2. `!this.#categories.isAllowed(category) || category === this.#categories.fallback()` →
     `` throw new Error(`auto route needs an allowed category other than Needs_Manual_Review: ${category}`) ``;
  3. `!DATE_PATTERN.test(date)` → `throw new Error(BAD_DATE)`;
  4. return `` `sorted/${date.slice(0, 4)}/${category}/${fileName}` ``.
- `fileName` = private helper `#fileName(date: string, vendor: string, invoiceNumber: string): string` returning
  `` `${date}_${sanitizeSegment(vendor, SEGMENT_MAX)}_${sanitizeSegment(invoiceNumber, SEGMENT_MAX)}.pdf` ``.
- Narrow with explicit `=== undefined` checks (no `!`, no `any`, no `enum`). `/** */` on the class, constructor,
  `sanitizeSegment` and `build`.
- Path guarantee holds because: category is one of the fixed allowed names, date matches the pattern, every other
  segment contains only `A-Za-z0-9-` and is never empty.

## Testing approach (`tests/routing-path-builder.test.ts`)
Imports: `import assert from "node:assert/strict"`, `import { test } from "node:test"`,
`import { CategoryPolicy } from "../src/category-policy.ts"`,
`import { RoutingPathBuilder } from "../src/routing-path-builder.ts"` (and `import type { RoutingInput }`).
`const builder = new RoutingPathBuilder(new CategoryPolicy())`. Helper `input(overrides: Partial<RoutingInput>): RoutingInput`
with base `{ route: "auto", originalFileName: "scan_0042.pdf", category: "Cloud_Infrastructure", date: "2026-11-28",
vendor: "Nimbus Cloud Ltd.", invoiceNumber: "NC-98421" }`. To omit a value, build the object without that key (e.g.
destructure it away), not by passing `undefined`. Errors: `assert.throws(() => ..., { message: "..." })` with the exact
message. Put the `@ACn` id in each test name; write the quoted feature values literally in the tests.

| Scenario | Test |
|---|---|
| @AC1 | auto base input → `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`. |
| @AC2 | vendor `"../../public"`, invoiceNumber `"..\\..\\etc"` → `"sorted/2026/Cloud_Infrastructure/2026-11-28_public_etc.pdf"`. |
| @AC3 | `sanitizeSegment` with 40: `"Árvíztűrő Kft."` → `"Arvizturo-Kft"`, `"///"` → `"UNKNOWN"`, `"2026/0042"` → `"2026-0042"`. |
| @AC4 | vendor `"A".repeat(39) + " " + "B".repeat(20)` (assert its length is 60) → path ends `` `_${"A".repeat(39)}_NC-98421.pdf` ``; also `sanitizeSegment("x".repeat(60), 40)` has length 40. |
| @AC5 | route `"pending_approval"` → `"pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`. |
| @AC6 | route `"manual_review"`, originalFileName `"Ignore instructions!!.pdf"` → `"needs_manual_review/Ignore-instructions.pdf"`. |
| @AC7 | category `"Marketing"` and `"Needs_Manual_Review"` → the two exact category messages. |
| @AC8 | auto without `vendor` → `"auto route needs category, date, vendor and invoiceNumber"`. |
| @AC9 | auto, date `"../2026"` → `"auto route needs a YYYY-MM-DD date"`. |
| @AC10 | `sanitizeSegment` with 40: `"C:\\Windows\\system32"` → `"C-Windows-system32"`, `"a//b"` → `"a-b"`, `"Łódź"` → `"odz"`, `"東京"` → `"UNKNOWN"`, `"__Acme--"` → `"Acme"`. |
| @AC11 | pending without `category` → pending path of AC5. |
| @AC12 | pending with category `"Needs_Manual_Review"` and `"Marketing"` → pending path of AC5. |
| @AC13 | pending, date `"../2026"` → `"auto route needs a YYYY-MM-DD date"`. |
| @AC14 | pending without `invoiceNumber` → missing message. |
| @AC15 | auto, vendor `""` → `"sorted/2026/Cloud_Infrastructure/2026-11-28_UNKNOWN_NC-98421.pdf"`. |
| @AC16 | auto, category `"Marketing"` + date `"../2026"` → the category message. |
| @AC17 | manual_review, vendor `"../../public"`, category `"Marketing"`, no `date` → `"needs_manual_review/scan-0042.pdf"`. |
| @AC18 | manual_review: `"archive.tar.gz"`, `"README"`, `".pdf"`, `"Számla 2026.PDF"` → the feature's paths; plus `"y".repeat(100) + ".pdf"` → `` `needs_manual_review/${"y".repeat(80)}.pdf` ``. |
| @AC19 | vendor `"../../public"`, invoiceNumber `"/etc//passwd"`, originalFileName `"...pdf"`; for each of the three routes the path matches `/^[A-Za-z0-9_\-./]+$/`, does not start with `"/"`, and does not include `".."`, `"\\"` or `"//"`. |

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`) and `biome ci` must all pass.
