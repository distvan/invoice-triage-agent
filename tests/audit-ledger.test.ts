import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AuditLedger, type LedgerEntry } from "../src/audit-ledger.ts";

const HEADER =
  "processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning";

const NIMBUS: LedgerEntry = {
  processedAt: "2026-12-06T10:00:00.000Z",
  originalFile: "01-nimbus-cloud.pdf",
  storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
  route: "auto",
  vendor: "Nimbus Cloud Ltd.",
  invoiceNumber: "NC-98421",
  date: "2026-11-28",
  amount: 145.5,
  currency: "EUR",
  category: "Cloud_Infrastructure",
  reasons: [],
  llmReasoning: "Invoice lists compute and storage usage",
};

function entry(overrides: Partial<LedgerEntry>): LedgerEntry {
  return { ...NIMBUS, ...overrides };
}

async function withDir(body: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "audit-ledger-"));
  try {
    await body(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function lines(text: string): string[] {
  assert.ok(text.endsWith("\n"), "file ends with a line break");
  return text.slice(0, -1).split("\n");
}

function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(i);
    if (inQuotes) {
      if (ch === '"') {
        if (text.charAt(i + 1) === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      record.push(cell);
      cell = "";
    } else if (ch === "\n") {
      record.push(cell);
      records.push(record);
      record = [];
      cell = "";
    } else {
      cell += ch;
    }
    i++;
  }
  if (cell !== "" || record.length > 0) {
    record.push(cell);
    records.push(record);
  }
  return records;
}

async function readCsv(dir: string): Promise<string> {
  return readFile(join(dir, "invoice_ledger.csv"), "utf8");
}

async function dataRow(dir: string): Promise<string[]> {
  const records = parseCsv(await readCsv(dir));
  assert.equal(records.length, 2);
  const row = records[1];
  assert.ok(row);
  assert.equal(row.length, 12);
  return row;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

test("AC1: first append writes header and the exact row", async () => {
  await withDir(async (dir) => {
    await new AuditLedger(dir).append(NIMBUS);
    const text = await readCsv(dir);
    const expectedRow =
      "2026-12-06T10:00:00.000Z,01-nimbus-cloud.pdf,sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf,auto,Nimbus Cloud Ltd.,NC-98421,2026-11-28,145.50,EUR,Cloud_Infrastructure,,Invoice lists compute and storage usage";
    assert.equal(text, `${HEADER}\n${expectedRow}\n`);
    const all = lines(text);
    assert.equal(all.length, 2);
    assert.equal(
      all[0],
      "processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning",
    );
    assert.equal(all[1], expectedRow);
    assert.notEqual(text.charCodeAt(0), 0xfeff);
  });
});

test("AC2: second append adds a row, no second header", async () => {
  await withDir(async (dir) => {
    const ledger = new AuditLedger(dir);
    await ledger.append(NIMBUS);
    await ledger.append(entry({ originalFile: "02-other.pdf", invoiceNumber: "X-1" }));
    const all = lines(await readCsv(dir));
    assert.equal(all.length, 3);
    assert.equal(all[0], HEADER);
    assert.equal(all.filter((line) => line === HEADER).length, 1);
  });
});

test("AC3: formula vendor is prefixed and quoted", async () => {
  await withDir(async (dir) => {
    await new AuditLedger(dir).append(entry({ vendor: '=HYPERLINK("http://x")' }));
    const text = await readCsv(dir);
    const raw = lines(text)[1];
    assert.ok(raw);
    assert.ok(raw.includes(`,auto,"'=HYPERLINK(""http://x"")",NC-98421,`));
    const row = await dataRow(dir);
    assert.equal(row[4], `'=HYPERLINK("http://x")`);
  });
});

test("AC4: reasons joined, null amount empty", async () => {
  await withDir(async (dir) => {
    await new AuditLedger(dir).append(
      entry({
        reasons: ["unknown vendor", "amount above approval threshold (500 EUR)"],
        amount: null,
      }),
    );
    const row = await dataRow(dir);
    assert.equal(row[10], "unknown vendor; amount above approval threshold (500 EUR)");
    assert.equal(row[7], "");
  });
});

test("AC5: reasoning with comma and line break round-trips", async () => {
  await withDir(async (dir) => {
    const reasoning = "Cloud usage, see line 2\nStorage";
    await new AuditLedger(dir).append(entry({ llmReasoning: reasoning }));
    const text = await readCsv(dir);
    assert.ok(text.endsWith(`,"Cloud usage, see line 2\nStorage"\n`));
    const row = await dataRow(dir);
    assert.equal(row.length, 12);
    assert.equal(row[11], reasoning);
  });
});

test("AC6: audit.jsonl one line per append", async () => {
  await withDir(async (dir) => {
    const ledger = new AuditLedger(dir);
    const second = entry({
      originalFile: "02-other.pdf",
      route: "review",
      amount: null,
      reasons: ["unknown vendor"],
      llmReasoning: "Unclear, needs review",
    });
    await ledger.append(NIMBUS);
    await ledger.append(second);
    const all = lines(await readFile(join(dir, "audit.jsonl"), "utf8"));
    assert.equal(all.length, 2);
    const [first, next] = all;
    assert.ok(first !== undefined && next !== undefined);
    assert.deepEqual(JSON.parse(first), NIMBUS);
    assert.deepEqual(JSON.parse(next), second);
  });
});

test("AC7: each trigger character is prefixed", async () => {
  const cases: readonly (readonly [string, string])[] = [
    ["=1+1", "'=1+1"],
    ["+36 1", "'+36 1"],
    ["-Acme", "'-Acme"],
    ["@SUM(A1)", "'@SUM(A1)"],
  ];
  for (const [vendor, cell] of cases) {
    await withDir(async (dir) => {
      await new AuditLedger(dir).append(entry({ vendor }));
      const raw = lines(await readCsv(dir))[1];
      assert.ok(raw);
      assert.ok(raw.includes(`,auto,${cell},NC-98421,`));
      const row = await dataRow(dir);
      assert.equal(row[4], cell);
    });
  }
});

test("AC8: tab and carriage return are prefixed", async () => {
  await withDir(async (dir) => {
    await new AuditLedger(dir).append(entry({ vendor: "\tAcme", category: "\rAcme" }));
    const text = await readCsv(dir);
    assert.ok(text.includes(",auto,'\tAcme,NC-98421,"));
    assert.ok(text.includes(`,EUR,"'\rAcme",,`));
    const row = await dataRow(dir);
    assert.equal(row[4], "'\tAcme");
    assert.equal(row[9], "'\rAcme");
  });
});

test("AC9: negative amount", async () => {
  await withDir(async (dir) => {
    await new AuditLedger(dir).append(entry({ amount: -12.5 }));
    const row = await dataRow(dir);
    assert.equal(row[7], "'-12.50");
  });
});

test("AC10: missing directory is created", async () => {
  await withDir(async (dir) => {
    const nested = join(dir, "ledger", "nested");
    await new AuditLedger(nested).append(NIMBUS);
    assert.ok(await exists(join(nested, "invoice_ledger.csv")));
    assert.ok(await exists(join(nested, "audit.jsonl")));
  });
});
