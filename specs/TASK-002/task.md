# TASK-002: Vendor registry

## Description
The harness checks the vendor the LLM extracted against a master list of known vendors (a vendor master record, as in
an ERP). A known vendor also tells which category its invoices normally belong to, so a later validator can reject a
category that does not fit the vendor. All vendors are fictional; real company names must not be used.

A `VendorRegistry` class in `src/vendor-registry.ts`, and an exported type in the same file:

```ts
export type VendorEntry = { name: string; aliases: readonly string[]; category: string };
```

- `constructor(entries: readonly VendorEntry[])`.
- `find(vendorName: string): VendorEntry | undefined` – looks the name up among every entry's `name` and `aliases`.
  The match ignores letter case, leading and trailing whitespace, and repeated inner whitespace
  (`"  nimbus   CLOUD "` matches the alias `"Nimbus Cloud"`). No partial or fuzzy matching: `"Nimbus"` finds nothing.
  Returns the entry (with its canonical `name`), or `undefined`.
- `expectedCategory(vendorName: string): string | undefined` – the `category` of the entry `find` returns.
- `static defaults(): VendorRegistry` – a registry with exactly these fictional vendors:

| name | aliases | category |
|---|---|---|
| `"Nimbus Cloud Ltd."` | `"Nimbus Cloud"` | `"Cloud_Infrastructure"` |
| `"Stratus Compute GmbH"` | `"Stratus Compute"` | `"Cloud_Infrastructure"` |
| `"Chatterbox Software Inc."` | `"Chatterbox"` | `"SaaS_Subscriptions"` |
| `"Notepad Labs"` | (none) | `"SaaS_Subscriptions"` |
| `"Paperclip Office Supply"` | `"Paperclip"` | `"Office_and_Hardware"` |
| `"Volt Energy Zrt."` | `"Volt Energy"` | `"Utilities_and_Telecom"` |
| `"Signal Telecom Kft."` | `"Signal Telecom"` | `"Utilities_and_Telecom"` |

- The constructor throws an `Error` with the message `"duplicate vendor name or alias: <name>"` when two entries share
  a name or alias after the same normalisation that `find` uses (e.g. `"Notepad Labs"` and `"notepad  labs"`).

## Acceptance Criteria
1. `VendorRegistry.defaults().find("Nimbus Cloud Ltd.")?.name` is `"Nimbus Cloud Ltd."`.
2. `VendorRegistry.defaults().find("  nimbus   CLOUD ")?.name` is `"Nimbus Cloud Ltd."` (alias, case and whitespace ignored).
3. `VendorRegistry.defaults().find("Nimbus")` is `undefined`; `find("Amazon Web Services")` is `undefined`.
4. `VendorRegistry.defaults().expectedCategory("Signal Telecom")` is `"Utilities_and_Telecom"`; `expectedCategory("Unknown Corp")` is `undefined`.
5. `new VendorRegistry([{ name: "Notepad Labs", aliases: [], category: "SaaS_Subscriptions" }, { name: "notepad  labs", aliases: [], category: "SaaS_Subscriptions" }])` throws `"duplicate vendor name or alias: notepad  labs"`.
6. `VendorRegistry.defaults()` contains exactly the 7 vendors of the table, each with the category given there.
