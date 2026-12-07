# Plan: TASK-002 Vendor registry

## Files
- Create `src/vendor-registry.ts`: `export type VendorEntry` and `export class VendorRegistry` (named exports, no
  default export).
- Create `tests/vendor-registry.test.ts`: `node:test` unit tests.
- Nothing else changes (`src/category-policy.ts` is not touched or imported; config files are protected).

## Design (`src/vendor-registry.ts`)

```ts
export type VendorEntry = { name: string; aliases: readonly string[]; category: string };
```
(Exactly as the task states; no `readonly` added to the type's fields; immutability comes from `Object.freeze`.)

Module-level helper (not exported):
```ts
function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase(); // D1
}
```

Module-level seed data (not exported), the seven vendors of the task table in table order, `aliases: []` for
`"Notepad Labs"`:
```ts
const DEFAULT_VENDORS: readonly VendorEntry[] = [ { name: "Nimbus Cloud Ltd.", aliases: ["Nimbus Cloud"], category: "Cloud_Infrastructure" }, ... ];
```

```ts
/** A master list of known vendors, looked up by name or alias, ignoring case and whitespace differences. */
export class VendorRegistry {
  readonly #byKey: Map<string, VendorEntry>;   // normalised name/alias -> frozen entry

  /** Builds the registry; throws an Error "duplicate vendor name or alias: <name>" if two entries share a normalised name or alias. */
  constructor(entries: readonly VendorEntry[])

  /** Returns the entry whose name or alias matches (case and whitespace ignored), or undefined. */
  find(vendorName: string): VendorEntry | undefined      // this.#byKey.get(normalize(vendorName))

  /** Returns the category of the entry find() returns, or undefined. */
  expectedCategory(vendorName: string): string | undefined  // this.find(vendorName)?.category

  /** Returns a new registry holding the seven built-in fictional vendors. */
  static defaults(): VendorRegistry                       // new VendorRegistry(DEFAULT_VENDORS)
}
```

Constructor algorithm:
1. `this.#byKey = new Map()`.
2. For each entry in order: build `frozen = Object.freeze({ name: entry.name, aliases: Object.freeze([...entry.aliases]), category: entry.category })` (D5).
3. For each value in `[entry.name, ...entry.aliases]` (name first, D2): `key = normalize(value)`;
   `existing = this.#byKey.get(key)`; if `existing !== undefined && existing !== frozen` → `throw new Error(\`duplicate vendor name or alias: ${value}\`)`
   (raw value, D2); if `existing === frozen` skip (D3); else `set(key, frozen)`.
- An ES private field (`#byKey`) or a `private readonly` field are both fine; no constructor parameter properties.
- No other validation (D4). No `any`, no `!`. `/** */` on the class and on every public member.

## Testing approach (`tests/vendor-registry.test.ts`)
Imports: `import { test } from "node:test"`, `import assert from "node:assert/strict"`,
`import { VendorRegistry } from "../src/vendor-registry.ts"` (plus `import type { VendorEntry }` if needed).
Every quoted value of `acceptance.feature` appears literally in the tests, including `"  nimbus   CLOUD "`,
`"notepad  labs"` (two spaces) and `"\tVolt\n Energy "` (as a TS string literal with escapes).

| Scenario | Test |
|---|---|
| @AC1 | `find by canonical name`: `defaults().find("Nimbus Cloud Ltd.")?.name` equals `"Nimbus Cloud Ltd."`. |
| @AC2 | `find by alias ignoring case and whitespace`: `find("  nimbus   CLOUD ")?.name` equals `"Nimbus Cloud Ltd."`. |
| @AC3 | `partial and unknown names find nothing`: `find("Nimbus")` and `find("Amazon Web Services")` are `undefined`. |
| @AC4 | `expectedCategory`: `"Signal Telecom"` → `"Utilities_and_Telecom"`; `"Unknown Corp"` → `undefined`. |
| @AC5 | `duplicate after normalisation throws`: `assert.throws(() => new VendorRegistry([...two entries from task AC5]), { message: "duplicate vendor name or alias: notepad  labs" })`; also check it is an `Error`. |
| @AC6 | `defaults holds the seven vendors`: for each table row, `assert.deepEqual(find(name), { name, aliases: [...], category })` (`aliases: []` for `"Notepad Labs"`), and each alias also finds the same entry by name. |
| @AC7 | `punctuation counts`: `find("Nimbus Cloud Ltd")` is `undefined`. |
| @AC8 | `tabs and line breaks are whitespace`: `find("\tVolt\n Energy ")?.name` equals `"Volt Energy Zrt."`. |
| @AC9 | `alias vs other name clash throws`: entries `{ name: "Chatterbox Software Inc.", aliases: ["Chatterbox"], ... }`, `{ name: "CHATTERBOX", aliases: [], ... }` → message `"duplicate vendor name or alias: CHATTERBOX"`. |
| @AC10 | `repeat within one entry is allowed`: `new VendorRegistry([{ name: "Chatterbox", aliases: ["chatterbox"], category: "SaaS_Subscriptions" }])` does not throw; `find("chatterbox")?.name` equals `"Chatterbox"`. |
| @AC11 | `found entries are frozen`: `const e = defaults().find("Notepad Labs")`; narrow `e !== undefined` with `assert.ok`; `assert.throws(() => { (e as { category: string }).category = "X"; }, TypeError)`; `Object.isFrozen(e)` and `Object.isFrozen(e.aliases)` true; `expectedCategory("Notepad Labs")` still `"SaaS_Subscriptions"`. Extra (D5): mutating an input entry/array after `new VendorRegistry(input)` does not change `find` results. |

Optional extras: `find("")` and `find("   ")` return `undefined` (D6); `new VendorRegistry([])` finds nothing (D4);
two `defaults()` calls return different instances (D7).

QA gate: `node --test`, `tsc` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`), `biome ci` must all pass.
