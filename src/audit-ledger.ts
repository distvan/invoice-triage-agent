import { access, appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/** One processed invoice as recorded in the audit ledger. */
export type LedgerEntry = {
  processedAt: string;
  originalFile: string;
  storedAs: string;
  route: string;
  vendor: string;
  invoiceNumber: string;
  date: string;
  amount: number | null;
  currency: string;
  category: string;
  reasons: readonly string[];
  llmReasoning: string;
};

const CSV_FILE = "invoice_ledger.csv";
const JSONL_FILE = "audit.jsonl";

/** Appends processed invoices to invoice_ledger.csv and audit.jsonl in one directory. */
export class AuditLedger {
  static readonly #HEADER =
    "processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning";

  readonly #directory: string;

  /** Creates a ledger writing into the given directory (created on the first append if missing). */
  constructor(directory: string) {
    this.#directory = directory;
  }

  /** Appends one CSV row (with the header if the CSV is new) and one JSONL line. */
  async append(entry: LedgerEntry): Promise<void> {
    await mkdir(this.#directory, { recursive: true });
    const csvPath = join(this.#directory, CSV_FILE);
    const jsonlPath = join(this.#directory, JSONL_FILE);

    let isNew = false;
    try {
      await access(csvPath);
    } catch (e: unknown) {
      if (typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT") {
        isNew = true;
      } else {
        throw e;
      }
    }

    const values: string[] = [
      entry.processedAt,
      entry.originalFile,
      entry.storedAs,
      entry.route,
      entry.vendor,
      entry.invoiceNumber,
      entry.date,
      entry.amount === null ? "" : entry.amount.toFixed(2),
      entry.currency,
      entry.category,
      entry.reasons.join("; "),
      entry.llmReasoning,
    ];
    const row = `${values.map((value) => AuditLedger.#cell(value)).join(",")}\n`;
    const text = isNew ? `${AuditLedger.#HEADER}\n${row}` : row;
    await appendFile(csvPath, text, "utf8");
    await appendFile(jsonlPath, `${JSON.stringify(entry)}\n`, "utf8");
  }

  static #cell(value: string): string {
    const protectedValue = /^[=+@\t\r-]/.test(value) ? `'${value}` : value;
    if (/[",\r\n]/.test(protectedValue)) {
      return `"${protectedValue.replaceAll('"', '""')}"`;
    }
    return protectedValue;
  }
}
