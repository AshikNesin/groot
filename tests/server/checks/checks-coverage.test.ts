import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { withRepoCopy } from "./repo-copy";

const repoRoot = process.cwd();
const WORKFLOW = ".github/workflows/test.yml";
const TIMEOUT = 60_000;

const step = (name: string, run: string) => `      - name: ${name}\n        run: ${run}\n`;

/** The gaps the guard reports in the workflow and the `verify` script. */
function gaps({ workflow = "", manifest = {} }: { workflow?: string; manifest?: object }) {
  return withRepoCopy((root) => {
    cpSync(path.join(repoRoot, ".groot"), path.join(root, ".groot"), { recursive: true });
    mkdirSync(path.join(root, path.dirname(WORKFLOW)), { recursive: true });
    writeFileSync(
      path.join(root, WORKFLOW),
      readFileSync(path.join(repoRoot, WORKFLOW), "utf8") + workflow,
    );
    const pkg = JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8"));
    writeFileSync(path.join(root, "package.json"), JSON.stringify({ ...pkg, ...manifest }));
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
      expect(gaps({ workflow: step("Boot", "node dist/server/bundle.js") })).toEqual([
        expect.stringContaining('step "Boot" runs after `pnpm verify`'),
      ]);
      expect(gaps({ workflow: step("Tests", "pnpm test") })).toEqual([
        expect.stringContaining('step "Tests" runs `pnpm test`'),
      ]);
    },
    TIMEOUT,
  );

  it(
    "fails when `pnpm verify` stops running the gates",
    () => {
      expect(gaps({ manifest: { scripts: { verify: "pnpm verify:static" } } })).toEqual([
        expect.stringContaining("Set it to `node scripts/gates.mjs`"),
      ]);
    },
    TIMEOUT,
  );

  it(
    "lets a child project add its own steps, but not run a gate outside `pnpm verify`",
    () => {
      const manifest = { name: "my-app" };
      expect(gaps({ manifest, workflow: step("Upload", "./upload.sh") })).toEqual([]);
      expect(gaps({ manifest, workflow: step("Lint", "pnpm check") })).toHaveLength(1);
    },
    TIMEOUT,
  );
});
