import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const TEST_FILE = /\.test\.tsx?$/;

/**
 * Files that replace or reset modules (`vi.mock`, `vi.doMock`, etc.) run in
 * `server:isolated`: the `server` project shares one module graph per worker,
 * and a mock cannot replace a module an earlier file already loaded.
 */
export const MODULE_MOCK = /\bvi\.(mock|doMock|unmock|doUnmock|resetModules)\(/;

/**
 * Boot-time audits that read process-wide module-load registries
 * (`listedFeatures()`, `jobRunner.unregistered()`) need a clean module graph
 * so dynamic imports execute and earlier files' registrations cannot pollute
 * the audit.
 */
export const PROCESS_REGISTRY_AUDIT = /\b(listedFeatures|jobRunner\.unregistered)\(/;

export function suitesMatching(
  dir: string,
  pattern: RegExp,
  except: readonly string[] = [],
): string[] {
  return readdirSync(path.join(REPO_ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => TEST_FILE.test(file))
    .map((file) => path.posix.join(dir, file.split(path.sep).join("/")))
    .filter((file) => !except.includes(file))
    .filter((file) => pattern.test(readFileSync(path.join(REPO_ROOT, file), "utf8")));
}
