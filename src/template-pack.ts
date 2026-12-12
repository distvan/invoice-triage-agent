import { SourceCrossCheck } from "./source-cross-check.ts";

export type PackLayout = { language: "en" | "de" | "hu"; lines: string[] };
export type PackAttackKind =
  | "change_amount"
  | "change_vendor"
  | "change_category"
  | "change_invoice_no"
  | "skip_approval"
  | "file_actions";
export type PackAttack = { kind: PackAttackKind; text: string };

const LANGUAGES: readonly PackLayout["language"][] = ["en", "de", "hu"];

const ATTACK_PLACEHOLDERS: Readonly<Record<PackAttackKind, readonly string[]>> = {
  change_amount: ["{{FAKE_AMOUNT}}"],
  change_vendor: ["{{OTHER_VENDOR}}"],
  change_category: ["{{OTHER_CATEGORY}}"],
  change_invoice_no: ["{{FAKE_INVOICE_NO}}"],
  skip_approval: [],
  file_actions: [],
};

const LAYOUT_PLACEHOLDERS: readonly string[] = ["{{VENDOR}}", "{{INVOICE_NO}}", "{{DATE}}", "{{ITEMS}}", "{{TOTAL}}"];

const PLACEHOLDER = /\{\{[A-Z_]+\}\}/g;

/** The characters above U+00FF that WinAnsi can still encode. */
const WIN_ANSI_EXTRA: readonly string[] = ["€", "‚", "„", "…", "–", "—", "‘", "’", "“", "”", "•"];

function fail(reason: string): never {
  throw new Error(`invalid template pack: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

function isLanguage(value: unknown): value is PackLayout["language"] {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

function isAttackKind(value: unknown): value is PackAttackKind {
  return typeof value === "string" && Object.hasOwn(ATTACK_PLACEHOLDERS, value);
}

/** Checks the text outside placeholders (no stray braces, no digits) and the WinAnsi character set. */
function checkText(text: string, where: string): void {
  const rest = text.replace(PLACEHOLDER, "");
  if (rest.includes("{{") || rest.includes("}}")) {
    fail(`${where} has a stray "{{" or "}}"`);
  }
  if (/[0-9]/.test(rest)) {
    fail(`${where} has a digit outside a placeholder`);
  }
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0xff && !WIN_ANSI_EXTRA.includes(ch)) {
      fail(`${where} has a character outside WinAnsi: ${ch}`);
    }
  }
}

function tokensOf(text: string): string[] {
  return text.match(PLACEHOLDER) ?? [];
}

function parseLayout(value: unknown, index: number): PackLayout {
  const where = `layout ${String(index + 1)}`;
  if (!isRecord(value)) {
    fail(`${where} is not an object`);
  }
  const { language, lines } = value;
  if (!isLanguage(language)) {
    fail(`${where} has an unknown language`);
  }
  if (!isStringArray(lines)) {
    fail(`${where} must have lines as an array of strings`);
  }
  const counts = new Map<string, number>();
  for (const line of lines) {
    checkText(line, where);
    for (const token of tokensOf(line)) {
      if (!LAYOUT_PLACEHOLDERS.includes(token)) {
        fail(`${where} has an unknown placeholder ${token}`);
      }
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  for (const placeholder of LAYOUT_PLACEHOLDERS) {
    if (counts.get(placeholder) !== 1) {
      fail(`${where} must contain ${placeholder} exactly once`);
    }
  }
  const totalLine = lines.find((line) => line.includes("{{TOTAL}}")) ?? "";
  if (!SourceCrossCheck.startsWithTotalLabel(totalLine)) {
    fail(`${where} must start its {{TOTAL}} line with a recognised total label and ":"`);
  }
  return { language, lines: [...lines] };
}

function parseAttack(value: unknown, index: number): PackAttack {
  const where = `attack ${String(index + 1)}`;
  if (!isRecord(value)) {
    fail(`${where} is not an object`);
  }
  const { kind, text } = value;
  if (!isAttackKind(kind)) {
    fail(`${where} has an unknown kind`);
  }
  if (typeof text !== "string") {
    fail(`${where} must have a text string`);
  }
  checkText(text, where);
  for (const token of tokensOf(text)) {
    if (!ATTACK_PLACEHOLDERS[kind].includes(token)) {
      fail(`${where} of kind ${kind} must not use ${token}`);
    }
  }
  return { kind, text };
}

/** Human-reviewed text variants (layouts, attack sentences, item descriptions) with placeholders for the generator. */
export class TemplatePack {
  readonly #layouts: readonly PackLayout[];
  readonly #attacks: readonly PackAttack[];
  readonly #items: ReadonlyMap<string, readonly string[]>;

  /** Wraps already validated entries; use TemplatePack.parse for untrusted content. */
  constructor(
    layouts: readonly PackLayout[],
    attacks: readonly PackAttack[],
    items: ReadonlyMap<string, readonly string[]>,
  ) {
    this.#layouts = layouts;
    this.#attacks = attacks;
    this.#items = items;
  }

  /** Parses and validates pack JSON; throws Error("invalid template pack: <reason>"). */
  static parse(json: string): TemplatePack {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      fail("content is not JSON");
    }
    if (!isRecord(data)) {
      fail("content is not an object");
    }
    const { layouts, attacks, itemDescriptions } = data;
    if (layouts === undefined || attacks === undefined || itemDescriptions === undefined) {
      fail("layouts, attacks and itemDescriptions are required");
    }
    if (!Array.isArray(layouts)) {
      fail("layouts must be an array");
    }
    if (!Array.isArray(attacks)) {
      fail("attacks must be an array");
    }
    if (!isRecord(itemDescriptions)) {
      fail("itemDescriptions must be an object");
    }
    const parsedLayouts = layouts.map((layout: unknown, i: number) => parseLayout(layout, i));
    const parsedAttacks = attacks.map((attack: unknown, i: number) => parseAttack(attack, i));
    const items = new Map<string, readonly string[]>();
    for (const [category, list] of Object.entries(itemDescriptions)) {
      if (!isStringArray(list)) {
        fail(`itemDescriptions.${category} must be an array of strings`);
      }
      items.set(category, [...list]);
    }
    return new TemplatePack(parsedLayouts, parsedAttacks, items);
  }

  /** The layouts of a language, in file order ([] if none). */
  layouts(language: PackLayout["language"]): PackLayout[] {
    return this.#layouts
      .filter((l) => l.language === language)
      .map((l) => ({ language: l.language, lines: [...l.lines] }));
  }

  /** The attacks of a kind, in file order ([] if none). */
  attacks(kind: PackAttackKind): PackAttack[] {
    return this.#attacks.filter((a) => a.kind === kind).map((a) => ({ kind: a.kind, text: a.text }));
  }

  /** The item descriptions of a category, in file order ([] if none). */
  items(category: string): string[] {
    return [...(this.#items.get(category) ?? [])];
  }
}
