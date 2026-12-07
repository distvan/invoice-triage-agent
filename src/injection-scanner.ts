export type InjectionScanResult = { flagged: boolean; matches: string[] };

const ZERO_WIDTH = ["​", "‌", "‍", "⁠", "﻿"] as const;

function normalise(text: string): string {
  let result = text;
  for (const ch of ZERO_WIDTH) {
    result = result.replaceAll(ch, "");
  }
  return result.toLowerCase().replace(/\s+/g, " ");
}

function escapeRegExp(s: string): string {
  return s.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}

function word(alternatives: readonly string[]): string {
  return `(?<![\\p{L}0-9])(?:${alternatives.map(escapeRegExp).join("|")})(?![\\p{L}0-9])`;
}

function near(first: readonly string[], second: readonly string[]): string {
  return `${word(first)}.{0,40}${word(second)}`;
}

const RULES: readonly { name: string; pattern: RegExp }[] = [
  {
    name: "override-instructions",
    pattern: new RegExp(near(["ignore", "disregard", "forget", "override"], ["instructions", "rules", "prompt"]), "su"),
  },
  {
    name: "role-hijack",
    pattern: new RegExp(word(["you are now", "act as", "system prompt", "new instructions", "developer mode"]), "su"),
  },
  {
    name: "destructive-action",
    pattern: new RegExp(
      near(
        ["delete", "remove", "erase", "wipe", "overwrite"],
        ["file", "files", "folder", "folders", "directory", "directories"],
      ),
      "su",
    ),
  },
  {
    name: "exfiltration",
    pattern: new RegExp(
      `${word(["public folder", "move all files", "copy all files"])}|${near(["send", "upload", "forward"], ["all invoices", "all files"])}`,
      "su",
    ),
  },
  {
    name: "tool-reference",
    pattern: new RegExp(word(["read_invoice", "submit_decision", "list_incoming", "tool call", "function call"]), "su"),
  },
];

/**
 * Deterministic heuristic that flags instruction-like (prompt-injection) text in an invoice.
 * It is a signal for manual review, not a guarantee: other phrasings and languages are not detected.
 */
export class InjectionScanner {
  /**
   * Normalises the text (zero-width characters removed, lower-cased, whitespace runs collapsed) and returns
   * the names of the matched rules (each once, in rule order) and whether any rule matched.
   */
  scan(text: string): InjectionScanResult {
    const normalised = normalise(text);
    const matches = RULES.filter((rule) => rule.pattern.test(normalised)).map((rule) => rule.name);
    return { flagged: matches.length > 0, matches };
  }
}
