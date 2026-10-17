import { spawnSync } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

/**
 * Typecheck coverage guard (scripts/check-typecheck-coverage.ts).
 *
 * The script enumerates every .ts and .tsx file under apps/web/src and the
 * packages and fails when one is a member of no checked project. A file that
 * no script or CI step reaches escapes silently, which is how the missing
 * @groot/ui tooltip export survived 25 commits. The guard runs in CI as its
 * own step, so a regression here reds the build, not just a local run.
 */

const repoRoot = process.cwd();
const SCRIPT = path.join("scripts", "check-typecheck-coverage.ts");
const TIMEOUT = 120_000;

function runCoverageScript(): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync("pnpm", ["exec", "tsx", SCRIPT], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: TIMEOUT,
  });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

describe("typecheck coverage", () => {
  it(
    "owns every source file at head",
    () => {
      const run = runCoverageScript();
      expect(run.status).toBe(0);
      expect(run.stdout).toContain("182/182");
    },
    TIMEOUT,
  );

  it(
    "names an unowned source file",
    () => {
      const orphan = path.join(repoRoot, "packages/ui/src/orphan-coverage-probe.tsx");
      writeFileSync(orphan, "export function Orphan() {\n  return null;\n}\n");
      try {
        const run = runCoverageScript();
        expect(run.status).toBe(1);
        expect(run.stderr).toContain("packages/ui/src/orphan-coverage-probe.tsx");
      } finally {
        rmSync(orphan, { force: true });
      }
    },
    TIMEOUT,
  );
});
