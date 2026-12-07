import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** What the registry remembers about one processed invoice. */
export type ProcessedEntry = { fileName: string; route: string; storedAs: string; processedAt: string };

/** Remembers processed invoice hashes in a JSON state file, so an invoice is never filed twice. */
export class ProcessedRegistry {
  readonly #filePath: string;
  readonly #entries: Map<string, ProcessedEntry>;

  private constructor(filePath: string, entries: Map<string, ProcessedEntry>) {
    this.#filePath = filePath;
    this.#entries = entries;
  }

  /** Returns the lower-case hex SHA-256 hash of the given bytes. */
  static hash(bytes: Uint8Array): string {
    return createHash("sha256").update(bytes).digest("hex");
  }

  /** Loads the registry from a JSON file; a missing file gives an empty registry, a corrupt one throws. */
  static async open(filePath: string): Promise<ProcessedRegistry> {
    let text: string;
    try {
      text = await readFile(filePath, "utf8");
    } catch (e: unknown) {
      if (typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT") {
        return new ProcessedRegistry(filePath, new Map());
      }
      throw e;
    }
    const corrupt = new Error(`processed registry is corrupt: ${filePath}`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw corrupt;
    }
    if (!ProcessedRegistry.#isRecord(parsed)) {
      throw corrupt;
    }
    const entries = new Map<string, ProcessedEntry>();
    for (const [key, value] of Object.entries(parsed)) {
      if (!ProcessedRegistry.#isEntry(value)) {
        throw corrupt;
      }
      entries.set(key, {
        fileName: value.fileName,
        route: value.route,
        storedAs: value.storedAs,
        processedAt: value.processedAt,
      });
    }
    return new ProcessedRegistry(filePath, entries);
  }

  static #isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  static #isEntry(value: unknown): value is ProcessedEntry {
    if (!ProcessedRegistry.#isRecord(value)) {
      return false;
    }
    return (
      typeof value.fileName === "string" &&
      typeof value.route === "string" &&
      typeof value.storedAs === "string" &&
      typeof value.processedAt === "string"
    );
  }

  /** Tells whether the given hash has been processed. */
  has(hash: string): boolean {
    return this.#entries.has(hash);
  }

  /** Returns the entry recorded for the given hash, or `undefined` if there is none. */
  get(hash: string): ProcessedEntry | undefined {
    return this.#entries.get(hash);
  }

  /** Adds or replaces the entry for a hash and saves the whole registry atomically (temp file, then rename). */
  async record(hash: string, entry: ProcessedEntry): Promise<void> {
    this.#entries.set(hash, { ...entry });
    const json = JSON.stringify(Object.fromEntries(this.#entries), null, 2);
    await mkdir(dirname(this.#filePath), { recursive: true });
    const tmp = `${this.#filePath}.tmp`;
    await writeFile(tmp, json, "utf8");
    await rename(tmp, this.#filePath);
  }
}
