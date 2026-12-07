import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { FileRouter } from "../src/file-router.ts";

const LONG_TARGET = "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf";
const OUTSIDE = { ok: false, error: "target path is outside the allowed folders" };
const INVALID = { ok: false, error: "invalid original file name" };
const NOT_FOUND = { ok: false, error: "original not found in incoming/" };
const NO_FREE = { ok: false, error: "no free target name" };
const SKIP_MESSAGE = "symbolic links cannot be created on this platform";

async function withRoot(body: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "file-router-"));
  await mkdir(join(root, "incoming"));
  try {
    await body(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function abs(root: string, rel: string): string {
  return join(root, ...rel.split("/"));
}

async function put(root: string, rel: string, text: string): Promise<void> {
  const path = abs(root, rel);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

test("@AC1 an invoice is filed and its original archived", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "%PDF original bytes");
    const result = await new FileRouter(root).route(
      "scan_0042.pdf",
      "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
    );
    assert.deepEqual(result, {
      ok: true,
      storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf",
      originalArchivedAs: "processed_originals/scan_0042.pdf",
    });
    assert.equal(await readFile(abs(root, LONG_TARGET), "utf8"), "%PDF original bytes");
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), false);
    assert.equal(await readFile(abs(root, "processed_originals/scan_0042.pdf"), "utf8"), "%PDF original bytes");
  });
});

test("@AC2 an existing target is never overwritten", async () => {
  await withRoot(async (root) => {
    const router = new FileRouter(root);
    await put(root, "incoming/scan_0042.pdf", "first invoice");
    const first = await router.route("scan_0042.pdf", LONG_TARGET);
    assert.equal(first.ok, true);
    await put(root, "incoming/scan_0043.pdf", "second invoice");
    const second = await router.route("scan_0043.pdf", LONG_TARGET);
    assert.deepEqual(second, {
      ok: true,
      storedAs: "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421_2.pdf",
      originalArchivedAs: "processed_originals/scan_0043.pdf",
    });
    assert.equal(await readFile(abs(root, LONG_TARGET), "utf8"), "first invoice");
    assert.equal(
      await readFile(abs(root, "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421_2.pdf"), "utf8"),
      "second invoice",
    );
  });
});

test("@AC3 an original name with a path is refused", async () => {
  await withRoot(async (root) => {
    const result = await new FileRouter(root).route("../secret.pdf", "sorted/a.pdf");
    assert.deepEqual(result, { ok: false, error: "invalid original file name" });
  });
});

test("@AC4 a target outside the allowed folders is refused", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    const router = new FileRouter(root);
    for (const target of ["../public/a.pdf", "processed_originals/a.pdf", "sorted/a.txt"]) {
      const result = await router.route("scan_0042.pdf", target);
      assert.deepEqual(result, { ok: false, error: "target path is outside the allowed folders" }, target);
      assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    }
  });
});

test("@AC5 a missing original is reported", async () => {
  await withRoot(async (root) => {
    const result = await new FileRouter(root).route("missing.pdf", "sorted/a.pdf");
    assert.deepEqual(result, { ok: false, error: "original not found in incoming/" });
  });
});

test("@AC6 a symbolic link out of the root is refused", async (t) => {
  await withRoot(async (root) => {
    const outside = await mkdtemp(join(tmpdir(), "file-router-outside-"));
    try {
      await put(root, "incoming/scan_0042.pdf", "original");
      try {
        await symlink(outside, join(root, "sorted"), "dir");
      } catch {
        t.skip(SKIP_MESSAGE);
        return;
      }
      const result = await new FileRouter(root).route("scan_0042.pdf", "sorted/a.pdf");
      assert.deepEqual(result, OUTSIDE);
      assert.deepEqual(await readdir(outside), []);
      assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});

test("@AC7 an archived name that is taken gets a suffix", async () => {
  await withRoot(async (root) => {
    await put(root, "processed_originals/scan_0042.pdf", "older original");
    await put(root, "incoming/scan_0042.pdf", "new original");
    const result = await new FileRouter(root).route("scan_0042.pdf", "sorted/a.pdf");
    assert.deepEqual(result, {
      ok: true,
      storedAs: "sorted/a.pdf",
      originalArchivedAs: "processed_originals/scan_0042_2.pdf",
    });
    assert.equal(await readFile(abs(root, "processed_originals/scan_0042.pdf"), "utf8"), "older original");
    assert.equal(await readFile(abs(root, "processed_originals/scan_0042_2.pdf"), "utf8"), "new original");
  });
});

test("@AC8 original names that are not bare pdf file names are refused", async () => {
  await withRoot(async (root) => {
    const router = new FileRouter(root);
    for (const name of ["a/scan.pdf", "..", "scan.txt", "scan.PDF"]) {
      assert.deepEqual(await router.route(name, "sorted/a.pdf"), INVALID, name);
    }
  });
});

test("@AC9 original names with a backslash or a NUL character are refused", async () => {
  await withRoot(async (root) => {
    const router = new FileRouter(root);
    assert.deepEqual(await router.route("a\\scan.pdf", "sorted/a.pdf"), INVALID);
    assert.deepEqual(await router.route("scan\u0000.pdf", "sorted/a.pdf"), INVALID);
  });
});

test("@AC10 a directory in incoming is not an original", async () => {
  await withRoot(async (root) => {
    await mkdir(abs(root, "incoming/folder.pdf"));
    const result = await new FileRouter(root).route("folder.pdf", "sorted/a.pdf");
    assert.deepEqual(result, NOT_FOUND);
  });
});

test("@AC10 a symbolic link in incoming is not an original", async (t) => {
  await withRoot(async (root) => {
    await put(root, "real.pdf", "real file");
    try {
      await symlink(join(root, "real.pdf"), abs(root, "incoming/link.pdf"), "file");
    } catch {
      t.skip(SKIP_MESSAGE);
      return;
    }
    const result = await new FileRouter(root).route("link.pdf", "sorted/a.pdf");
    assert.deepEqual(result, NOT_FOUND);
  });
});

test("@AC11 other malformed target paths are refused", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    const router = new FileRouter(root);
    const targets = [
      "/sorted/a.pdf",
      "sorted//a.pdf",
      "sorted/x/../a.pdf",
      "sorted/a..b.pdf",
      "sorted/a.PDF",
      "sortedx/a.pdf",
      "pending_approval/a.pdf.gz",
    ];
    for (const target of targets) {
      assert.deepEqual(await router.route("scan_0042.pdf", target), OUTSIDE, target);
    }
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
  });
});

test("@AC12 the first failing check decides", async () => {
  await withRoot(async (root) => {
    const router = new FileRouter(root);
    assert.deepEqual(await router.route("../secret.pdf", "../x.pdf"), {
      ok: false,
      error: "invalid original file name",
    });
    assert.deepEqual(await router.route("missing.pdf", "../x.pdf"), {
      ok: false,
      error: "original not found in incoming/",
    });
  });
});

test("@AC13 no free target name", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    await put(root, "sorted/a.pdf", "taken");
    await put(root, "sorted/a_2.pdf", "taken");
    for (let n = 3; n <= 99; n++) {
      await put(root, `sorted/a_${n}.pdf`, "taken");
    }
    assert.equal(await exists(abs(root, "sorted/a_99.pdf")), true);
    const result = await new FileRouter(root).route("scan_0042.pdf", "sorted/a.pdf");
    assert.deepEqual(result, { ok: false, error: "no free target name" });
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    assert.equal(await exists(abs(root, "sorted/a_100.pdf")), false);
  });
});

test("@AC14 no free archive name keeps the copy and the original", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    await put(root, "processed_originals/scan_0042.pdf", "taken");
    await put(root, "processed_originals/scan_0042_2.pdf", "taken");
    for (let n = 3; n <= 99; n++) {
      await put(root, `processed_originals/scan_0042_${n}.pdf`, "taken");
    }
    assert.equal(await exists(abs(root, "processed_originals/scan_0042_99.pdf")), true);
    const result = await new FileRouter(root).route("scan_0042.pdf", "needs_manual_review/a.pdf");
    assert.deepEqual(result, NO_FREE);
    assert.equal(await exists(abs(root, "needs_manual_review/a.pdf")), true);
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
  });
});

test("D2 an original name containing .. is valid", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/a..b.pdf", "dotted original");
    const result = await new FileRouter(root).route("a..b.pdf", "sorted/a.pdf");
    assert.deepEqual(result, {
      ok: true,
      storedAs: "sorted/a.pdf",
      originalArchivedAs: "processed_originals/a..b.pdf",
    });
    assert.equal(await readFile(abs(root, "sorted/a.pdf"), "utf8"), "dotted original");
  });
});

test("D3 the root may be reached through a symbolic link", async (t) => {
  const realRoot = await mkdtemp(join(tmpdir(), "file-router-real-"));
  const linkDir = await mkdtemp(join(tmpdir(), "file-router-link-"));
  const linkRoot = join(linkDir, "root");
  try {
    await put(realRoot, "incoming/scan_0042.pdf", "linked original");
    try {
      await symlink(realRoot, linkRoot, "dir");
    } catch {
      t.skip(SKIP_MESSAGE);
      return;
    }
    const result = await new FileRouter(linkRoot).route("scan_0042.pdf", "sorted/a.pdf");
    assert.deepEqual(result, {
      ok: true,
      storedAs: "sorted/a.pdf",
      originalArchivedAs: "processed_originals/scan_0042.pdf",
    });
    assert.equal(await readFile(abs(realRoot, "sorted/a.pdf"), "utf8"), "linked original");
    assert.equal(await exists(abs(realRoot, "processed_originals/scan_0042.pdf")), true);
  } finally {
    // Removing the folder that holds the link removes the link itself, not what it points to.
    await rm(linkDir, { recursive: true, force: true });
    await rm(realRoot, { recursive: true, force: true });
  }
});

test("@AC15 a symbolic link inside the root is refused too", async (t) => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    const target = join(root, "needs_manual_review");
    await mkdir(target);
    try {
      await symlink(target, join(root, "pending_approval"), "dir");
    } catch {
      t.skip(SKIP_MESSAGE);
      return;
    }
    const result = await new FileRouter(root).route("scan_0042.pdf", "pending_approval/a.pdf");
    assert.deepEqual(result, OUTSIDE);
    assert.deepEqual(await readdir(target), []);
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
  });
});

test("D3 a nested target below a link out of the root creates nothing outside", async (t) => {
  await withRoot(async (root) => {
    const outside = await mkdtemp(join(tmpdir(), "file-router-outside-"));
    try {
      await put(root, "incoming/scan_0042.pdf", "original");
      try {
        await symlink(outside, join(root, "sorted"), "dir");
      } catch {
        t.skip(SKIP_MESSAGE);
        return;
      }
      const result = await new FileRouter(root).route("scan_0042.pdf", "sorted/2026/a.pdf");
      assert.deepEqual(result, OUTSIDE);
      assert.deepEqual(await readdir(outside), []);
      assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});

test("D3 a nested target below a link inside the root creates nothing", async (t) => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    const target = join(root, "needs_manual_review");
    await mkdir(target);
    try {
      await symlink(target, join(root, "pending_approval"), "dir");
    } catch {
      t.skip(SKIP_MESSAGE);
      return;
    }
    const result = await new FileRouter(root).route("scan_0042.pdf", "pending_approval/x/a.pdf");
    assert.deepEqual(result, OUTSIDE);
    assert.deepEqual(await readdir(join(root, "needs_manual_review")), []);
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
  });
});

test("D5 a regular file where a target folder should be rejects", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    await put(root, "sorted", "not a folder");
    await assert.rejects(new FileRouter(root).route("scan_0042.pdf", "sorted/a.pdf"));
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    assert.equal(await readFile(abs(root, "sorted"), "utf8"), "not a folder");
  });
});

test("D5 a regular file where a nested target folder should be rejects", async () => {
  await withRoot(async (root) => {
    await put(root, "incoming/scan_0042.pdf", "original");
    await put(root, "sorted/2026", "not a folder");
    await assert.rejects(new FileRouter(root).route("scan_0042.pdf", "sorted/2026/a.pdf"));
    assert.equal(await exists(abs(root, "incoming/scan_0042.pdf")), true);
    assert.equal(await readFile(abs(root, "sorted/2026"), "utf8"), "not a folder");
  });
});
