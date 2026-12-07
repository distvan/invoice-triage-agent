import assert from "node:assert/strict";
import { access, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type ProcessedEntry, ProcessedRegistry } from "../src/processed-registry.ts";

const ENTRY: ProcessedEntry = {
  fileName: "01-nimbus-cloud.pdf",
  route: "auto",
  storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
  processedAt: "2026-12-06T10:00:00.000Z",
};

async function withDir(body: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "processed-registry-"));
  try {
    await body(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

test("AC1: hash is the lower-case hex SHA-256 of the bytes", () => {
  assert.equal(
    ProcessedRegistry.hash(new TextEncoder().encode("abc")),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});

test("AC2: a missing state file gives an empty registry", async () => {
  await withDir(async (dir) => {
    const registry = await ProcessedRegistry.open(join(dir, "state.json"));
    assert.equal(registry.has("x"), false);
    assert.equal(registry.get("x"), undefined);
  });
});

test("AC3: a recorded entry is found by a newly opened registry", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "state.json");
    const h = ProcessedRegistry.hash(new TextEncoder().encode("invoice bytes"));
    const registry = await ProcessedRegistry.open(path);
    await registry.record(h, {
      fileName: "01-nimbus-cloud.pdf",
      route: "auto",
      storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
      processedAt: "2026-12-06T10:00:00.000Z",
    });
    const reopened = await ProcessedRegistry.open(path);
    assert.equal(reopened.has(h), true);
    assert.equal(reopened.get(h)?.fileName, "01-nimbus-cloud.pdf");
    assert.deepEqual(reopened.get(h), ENTRY);
  });
});

for (const content of ["not json", "[]"]) {
  test(`AC4: a state file containing ${content} is corrupt`, async () => {
    await withDir(async (dir) => {
      const path = join(dir, "state.json");
      await writeFile(path, content, "utf8");
      await assert.rejects(ProcessedRegistry.open(path), {
        message: `processed registry is corrupt: ${path}`,
      });
    });
  });
}

test("AC5: saving leaves no temporary file behind", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "state.json");
    const registry = await ProcessedRegistry.open(path);
    await registry.record("abcd", ENTRY);
    assert.deepEqual(await readdir(dir), ["state.json"]);
    assert.equal(await exists(`${path}.tmp`), false);
  });
});

test("AC6: missing parent folders of the state file are created", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "a", "b", "state.json");
    const registry = await ProcessedRegistry.open(path);
    await registry.record("abcd", ENTRY);
    assert.equal(await exists(path), true);
    const reopened = await ProcessedRegistry.open(path);
    assert.equal(reopened.has("abcd"), true);
  });
});

test("AC7: recording a known hash replaces its entry", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "state.json");
    const registry = await ProcessedRegistry.open(path);
    await registry.record("abcd", ENTRY);
    await registry.record("abcd", { ...ENTRY, fileName: "renamed-copy.pdf" });
    const reopened = await ProcessedRegistry.open(path);
    assert.equal(reopened.get("abcd")?.fileName, "renamed-copy.pdf");
  });
});

test("AC8: an entry without all four string fields is corrupt", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "state.json");
    await writeFile(path, JSON.stringify({ h: { fileName: "a.pdf" } }), "utf8");
    await assert.rejects(ProcessedRegistry.open(path), {
      message: `processed registry is corrupt: ${path}`,
    });
  });
});

test("AC9: the state file is 2-space indented JSON in insertion order", async () => {
  await withDir(async (dir) => {
    const path = join(dir, "state.json");
    const registry = await ProcessedRegistry.open(path);
    await registry.record("bbbb", ENTRY);
    await registry.record("aaaa", ENTRY);
    const text = await readFile(path, "utf8");
    assert.equal(text, JSON.stringify({ bbbb: ENTRY, aaaa: ENTRY }, null, 2));
  });
});
