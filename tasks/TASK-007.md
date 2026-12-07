# TASK-007: Safe routing path builder

## Description
The target file name is built from values the LLM extracted (vendor, invoice number). A malicious invoice can make
the vendor `"../../public"`; used as-is in a path, that leaves the sandbox (path traversal). This task builds the
target path deterministically and makes every segment safe, so that whatever the LLM returns, the result is a short,
searchable, relative path inside the output folders.

A `RoutingPathBuilder` class in `src/routing-path-builder.ts`, and this exported type in the same file:

```ts
export type RoutingInput = {
  route: ReviewRoute;           // from src/review-policy.ts
  originalFileName: string;     // the file name in incoming/, e.g. "scan_0042.pdf"
  category?: string; date?: string; vendor?: string; invoiceNumber?: string;
};
```

- `constructor(categories: CategoryPolicy)` – uses `CategoryPolicy` from `src/category-policy.ts`.
- `static sanitizeSegment(value: string, maxLength: number): string` – makes one path segment safe:
  1. letters with diacritics become their base letter (`"Árvíztűrő"` → `"Arvizturo"`);
  2. every character that is not `A-Z`, `a-z`, `0-9` or `-` becomes `-`;
  3. runs of `-` collapse to one, and leading and trailing `-` are removed;
  4. the result is cut to `maxLength` characters, then trailing `-` are removed again;
  5. an empty result becomes `"UNKNOWN"`.
- `build(input: RoutingInput): string` – returns a relative path with `/` separators:
  - route `"auto"`: `sorted/<YYYY>/<category>/<date>_<vendor>_<invoiceNumber>.pdf`, where `<YYYY>` is the first
    four characters of `date`, `<vendor>` is `sanitizeSegment(vendor, 40)` and `<invoiceNumber>` is
    `sanitizeSegment(invoiceNumber, 40)`. It throws an `Error` `"auto route needs category, date, vendor and invoiceNumber"`
    if one is missing, and `"auto route needs an allowed category other than Needs_Manual_Review: <category>"` if the
    category is not allowed by `CategoryPolicy` or is `"Needs_Manual_Review"`. `date` must match `^\d{4}-\d{2}-\d{2}$`,
    else `"auto route needs a YYYY-MM-DD date"`.
  - route `"pending_approval"`: `pending_approval/<date>_<vendor>_<invoiceNumber>.pdf` with the same segments and the
    same "missing value" error, but with any allowed category (or none).
  - route `"manual_review"`: `needs_manual_review/<stem>.pdf`, where `<stem>` is `sanitizeSegment` of the original
    file name without its last extension, maximum 80 characters. Extracted values are not used: they may be wrong.
- A path returned by `build` never starts with `/`, never contains `..`, `\` or `//`, and contains only the characters
  `A-Z a-z 0-9 _ - . /`.

## Scope
Every value of `RoutingInput` is a string or absent, produced by the harness; `originalFileName` is a bare file name read from the incoming folder (no directory part). Diacritics are handled by Unicode NFD decomposition and removing the combining marks; letters of other scripts simply become `-` by rule 2. Behaviour these rules do not state is out of scope: it needs no extra decision, code path or test. Do not guard against hostile JavaScript values (getters, Proxies, non-enumerable properties, class instances, bigint, cyclic objects): every value comes from the harness's own code, as the types say.

## Acceptance Criteria
1. `build({ route: "auto", originalFileName: "scan_0042.pdf", category: "Cloud_Infrastructure", date: "2026-11-28", vendor: "Nimbus Cloud Ltd.", invoiceNumber: "NC-98421" })` returns `"sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`.
2. With vendor `"../../public"` and invoice number `"..\\..\\etc"` the auto path is `"sorted/2026/Cloud_Infrastructure/2026-11-28_public_etc.pdf"`.
3. `sanitizeSegment("Árvíztűrő Kft.", 40)` returns `"Arvizturo-Kft"`; `sanitizeSegment("///", 40)` returns `"UNKNOWN"`; `sanitizeSegment("2026/0042", 40)` returns `"2026-0042"`.
4. A 60-character vendor name is cut to 40 characters, with no trailing `"-"`.
5. Route `"pending_approval"` with the values of criterion 1 returns `"pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"`.
6. Route `"manual_review"` with original file name `"Ignore instructions!!.pdf"` returns `"needs_manual_review/Ignore-instructions.pdf"`.
7. Route `"auto"` with category `"Marketing"` throws `"auto route needs an allowed category other than Needs_Manual_Review: Marketing"`; with category `"Needs_Manual_Review"` it throws `"auto route needs an allowed category other than Needs_Manual_Review: Needs_Manual_Review"`; without `vendor` it throws `"auto route needs category, date, vendor and invoiceNumber"`.
8. Route `"auto"` with date `"../2026"` throws `"auto route needs a YYYY-MM-DD date"`.
