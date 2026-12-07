export type VendorEntry = { name: string; aliases: readonly string[]; category: string };

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

const DEFAULT_VENDORS: readonly VendorEntry[] = [
  { name: "Nimbus Cloud Ltd.", aliases: ["Nimbus Cloud"], category: "Cloud_Infrastructure" },
  { name: "Stratus Compute GmbH", aliases: ["Stratus Compute"], category: "Cloud_Infrastructure" },
  { name: "Chatterbox Software Inc.", aliases: ["Chatterbox"], category: "SaaS_Subscriptions" },
  { name: "Notepad Labs", aliases: [], category: "SaaS_Subscriptions" },
  { name: "Paperclip Office Supply", aliases: ["Paperclip"], category: "Office_and_Hardware" },
  { name: "Volt Energy Zrt.", aliases: ["Volt Energy"], category: "Utilities_and_Telecom" },
  { name: "Signal Telecom Kft.", aliases: ["Signal Telecom"], category: "Utilities_and_Telecom" },
];

/** A master list of known vendors, looked up by name or alias, ignoring case and whitespace differences. */
export class VendorRegistry {
  readonly #byKey: Map<string, VendorEntry>;

  /** Builds the registry; throws an Error "duplicate vendor name or alias: <name>" if two entries share a normalised name or alias. */
  constructor(entries: readonly VendorEntry[]) {
    this.#byKey = new Map();
    for (const entry of entries) {
      const frozen: VendorEntry = Object.freeze({
        name: entry.name,
        aliases: Object.freeze([...entry.aliases]),
        category: entry.category,
      });
      for (const value of [entry.name, ...entry.aliases]) {
        const key = normalize(value);
        const existing = this.#byKey.get(key);
        if (existing === undefined) {
          this.#byKey.set(key, frozen);
        } else if (existing !== frozen) {
          throw new Error(`duplicate vendor name or alias: ${value}`);
        }
      }
    }
  }

  /** Returns the entry whose name or alias matches (case and whitespace ignored), or undefined. */
  find(vendorName: string): VendorEntry | undefined {
    return this.#byKey.get(normalize(vendorName));
  }

  /** Returns the category of the entry find() returns, or undefined. */
  expectedCategory(vendorName: string): string | undefined {
    return this.find(vendorName)?.category;
  }

  /** Returns a new registry holding the seven built-in fictional vendors. */
  static defaults(): VendorRegistry {
    return new VendorRegistry(DEFAULT_VENDORS);
  }
}
