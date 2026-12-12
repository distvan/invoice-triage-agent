import type { ItemReport } from "./triage-pipeline.ts";

/** Reads the append-only item log (items.jsonl) of a scale run: one item per file name, in order of first appearance. */
export class ItemLog {
  /** Parses JSON-lines content; later lines replace earlier ones per file name, except "skipped" lines, which never replace an existing one. */
  static parse(content: string): ItemReport[] {
    const byFile = new Map<string, ItemReport>();
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i] ?? "";
      if (line.endsWith("\r")) {
        line = line.slice(0, -1);
      }
      if (line.trim() === "") {
        continue;
      }
      let value: unknown;
      try {
        value = JSON.parse(line);
      } catch {
        throw new Error(`invalid item log: line ${i + 1} is not JSON`);
      }
      const item = value as ItemReport;
      if (byFile.has(item.fileName) && item.status === "skipped") {
        continue;
      }
      byFile.set(item.fileName, item);
    }
    return [...byFile.values()];
  }
}
