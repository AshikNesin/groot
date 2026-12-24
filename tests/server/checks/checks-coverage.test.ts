import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { withRepoCopy } from "./repo-copy";

const repoRoot = process.cwd();
const WORKFLOW = ".github/workflows/test.yml";
const TIMEOUT = 60_000;

const step = (name: string, run: string) => `      - name: ${name}\n        run: ${run}\n`;

const VERIFY = { verify: "node scripts/gates.mjs" };

/**
 * The gaps the guard reports for a workflow of `pnpm verify` and `after`. The
 * package name and the workflow are the test's own, because this suite syncs to
 * child projects, which have other ones.
 */
function gaps({ name = "groot", scripts = VERIFY, after = "" }) {
  return withRepoCopy((root) => {
    cpSync(path.join(repoRoot, ".groot"), path.join(root, ".groot"), { recursive: true });
    mkdirSync(path.join(root, path.dirname(WORKFLOW)), { recursive: true });
    writeFileSync(
      path.join(root, WORKFLOW),
      `jobs:\n  test:\n    steps:\n${step("Verify", "pnpm verify")}${after}`,
    );
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name, type: "module", scripts }),
    );
    const run = spawnSync(
      "pnpm",
      ["exec", "tsx", path.join(root, "scripts/check-checks-coverage.ts")],
      { cwd: repoRoot, encoding: "utf8" },
    );
    // The copy holds no test areas, so the ownership checks report those.
    return run.stderr.split("\n").filter((line) => /gate|verify/.test(line));
  });
}

describe("checks coverage of the Tests workflow", () => {
  it(
    "fails on a step a local `pnpm verify` would not run",
    () => {
      expect(gaps({ after: step("Boot", "node dist/server/bundle.js") })).toEqual([
        expect.stringContaining('step "Boot" runs after `pnpm verify`'),
      ]);
      expect(gaps({ after: step("Tests", "pnpm test") })).toEqual([
        expect.stringContaining('step "Tests" runs `pnpm test`'),
      ]);
    },
    TIMEOUT,
  );

  it(
    "fails when `pnpm verify` stops running the gates",
    () => {
      expect(gaps({ scripts: { verify: "pnpm verify:static" } })).toEqual([
        expect.stringContaining("Set it to `node scripts/gates.mjs`"),
      ]);
    },
    TIMEOUT,
  );

  it(
    "lets a child project add its own steps, but not run a gate outside `pnpm verify`",
    () => {
      const name = "my-app";
      expect(gaps({ name, after: step("Upload", "./upload.sh") })).toEqual([]);
      expect(gaps({ name, after: step("Lint", "pnpm check") })).toHaveLength(1);
    },
    TIMEOUT,
  );
});
