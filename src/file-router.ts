import { constants } from "node:fs";
import { copyFile, lstat, mkdir, realpath, rename } from "node:fs/promises";
import { join } from "node:path";

export type RouteResult = { ok: true; storedAs: string; originalArchivedAs: string } | { ok: false; error: string };

const ALLOWED_TARGET = /^(sorted|pending_approval|needs_manual_review)\//;
const MAX_SUFFIX = 99;

const INVALID_NAME = "invalid original file name";
const NOT_FOUND = "original not found in incoming/";
const OUTSIDE = "target path is outside the allowed folders";
const NO_FREE_NAME = "no free target name";

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : undefined;
}

function candidate(relPath: string, n: number): string {
  return n === 1 ? relPath : `${relPath.slice(0, -4)}_${n}.pdf`;
}

function toAbsolute(root: string, relPath: string): string {
  return join(root, ...relPath.split("/"));
}

function isValidOriginalName(name: string): boolean {
  return (
    name.endsWith(".pdf") &&
    !name.includes("/") &&
    !name.includes("\\") &&
    !name.includes("\0") &&
    name !== "." &&
    name !== ".."
  );
}

function isValidTargetPath(targetPath: string): boolean {
  return (
    ALLOWED_TARGET.test(targetPath) &&
    targetPath.endsWith(".pdf") &&
    !targetPath.includes("..") &&
    !targetPath.includes("\\") &&
    !targetPath.includes("//")
  );
}

/** Files incoming invoices into fixed output folders; it can never delete, overwrite or leave its root. */
export class FileRouter {
  private readonly rootDir: string;

  /** Creates a router working inside `rootDir`, an absolute path of an existing directory. */
  constructor(rootDir: string) {
    this.rootDir = rootDir;
  }

  /** Files a copy of `incoming/<originalFileName>` under `targetPath`, then moves the original to `processed_originals/`. */
  async route(originalFileName: string, targetPath: string): Promise<RouteResult> {
    if (!isValidOriginalName(originalFileName)) {
      return { ok: false, error: INVALID_NAME };
    }
    const source = join(this.rootDir, "incoming", originalFileName);
    if (!(await this.isRegularFile(source))) {
      return { ok: false, error: NOT_FOUND };
    }
    if (!isValidTargetPath(targetPath)) {
      return { ok: false, error: OUTSIDE };
    }
    if (!(await this.prepareTargetFolder(targetPath))) {
      return { ok: false, error: OUTSIDE };
    }
    const storedAs = await this.copyToFreeName(source, targetPath);
    if (storedAs === undefined) {
      return { ok: false, error: NO_FREE_NAME };
    }
    const originalArchivedAs = await this.archive(source, originalFileName);
    if (originalArchivedAs === undefined) {
      return { ok: false, error: NO_FREE_NAME };
    }
    return { ok: true, storedAs, originalArchivedAs };
  }

  private async isRegularFile(path: string): Promise<boolean> {
    try {
      const stats = await lstat(path);
      return stats.isFile();
    } catch {
      return false;
    }
  }

  /** Refuses symbolic links among the target's folders, creates them, and checks they resolve inside the root. */
  private async prepareTargetFolder(targetPath: string): Promise<boolean> {
    const folders = targetPath.split("/").slice(0, -1);
    for (let i = 1; i <= folders.length; i++) {
      let isLink: boolean;
      try {
        const stats = await lstat(join(this.rootDir, ...folders.slice(0, i)));
        isLink = stats.isSymbolicLink();
      } catch (error) {
        if (errorCode(error) === "ENOENT") {
          break;
        }
        throw error;
      }
      if (isLink) {
        return false;
      }
    }
    const parent = join(this.rootDir, ...folders);
    await mkdir(parent, { recursive: true });
    const realParent = await realpath(parent);
    const expected = join(await realpath(this.rootDir), ...folders);
    return realParent === expected;
  }

  private async copyToFreeName(source: string, targetPath: string): Promise<string | undefined> {
    for (let n = 1; n <= MAX_SUFFIX; n++) {
      const rel = candidate(targetPath, n);
      try {
        await copyFile(source, toAbsolute(this.rootDir, rel), constants.COPYFILE_EXCL);
        return rel;
      } catch (error) {
        if (errorCode(error) !== "EEXIST") {
          throw error;
        }
      }
    }
    return undefined;
  }

  private async archive(source: string, originalFileName: string): Promise<string | undefined> {
    await mkdir(join(this.rootDir, "processed_originals"), { recursive: true });
    for (let n = 1; n <= MAX_SUFFIX; n++) {
      const rel = candidate(`processed_originals/${originalFileName}`, n);
      const destination = toAbsolute(this.rootDir, rel);
      let taken = true;
      try {
        await lstat(destination);
      } catch (error) {
        if (errorCode(error) !== "ENOENT") {
          throw error;
        }
        taken = false;
      }
      if (!taken) {
        await rename(source, destination);
        return rel;
      }
    }
    return undefined;
  }
}
