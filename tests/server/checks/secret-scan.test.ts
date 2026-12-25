import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

// Stands in for the gitleaks binary: finds LEAK in the commits it is told to
// scan, or anywhere in the working tree when gitleaks is asked to scan `dir`.
const GITLEAKS = `mode=git; for arg; do case $arg in --log-opts=*) range=\${arg#--log-opts=} ;; dir) mode=dir ;; esac; done
if [ "$mode" = dir ]; then
  last=""; for arg; do last=$arg; done
  if grep -rq --exclude-dir=.git --exclude-dir=node_modules '^LEAK' "$last"; then echo "leaks found"; exit 1; fi
else
  if git log -p $range | grep -q '^+LEAK'; then echo "leaks found"; exit 1; fi
fi
echo "no leaks found"`;
const LEAKS_FOUND = "leaks found";

let root: string;
let bin: string;

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Dev", "-c", "user.email=dev@example.com", ...args], {
    cwd: root,
    encoding: "utf8",
  }).trim();

function commit(file: string, body: string): string {
  writeFileSync(path.join(root, file), body);
  git("add", "-A");
  git("-c", "commit.gpgsign=false", "commit", "-q", "-m", file);
  return git("rev-parse", "HEAD");
}

function executable(file: string, body: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

/** Puts a program ahead of the real one for the gates under test. */
const stub = (name: string, body: string) => executable(path.join(bin, name), body);

/** Runs the static gates. Every gate but the scan runs through the stubbed `pnpm`. */
function staticGates({ base, ci }: { base: string; ci?: "CI" | "GITHUB_ACTIONS" }) {
  const { CI: _ci, GITHUB_ACTIONS: _actions, ...env } = process.env;
  const run = spawnSync("node", ["scripts/gates.mjs", "--static"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...env,
      ...(ci && { [ci]: "true" }),
      PATH: `${bin}:${env.PATH}`,
      SECRET_SCAN_BASE: base,
    },
  });
  return {
    status: run.status,
    out: `${run.stdout}${run.stderr}`,
    lastLine: run.stdout.trim().split("\n").at(-1),
  };
}

function installGitleaks() {
  const version = execFileSync("sed", ["-n", "s/^version=//p", "scripts/secret-scan.sh"], {
    encoding: "utf8",
  }).trim();
  executable(path.join(root, `node_modules/.cache/gitleaks-${version}/gitleaks`), GITLEAKS);
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "secret-scan-"));
  bin = path.join(root, "node_modules/stubs");
  for (const file of ["scripts/gates.mjs", "scripts/secret-scan.sh", "scripts/lib"]) {
    cpSync(file, path.join(root, file), { recursive: true });
  }
  mkdirSync(path.join(root, "apps/web/drizzle"), { recursive: true });
  git("init", "-q", "-b", "main");
  stub("pnpm", "exit 0");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the secret scan among the static gates", () => {
  it("runs on a push whose other gates fail, because the next push starts after it", () => {
    installGitleaks();
    const before = commit(".gitignore", "node_modules\n");
    const leaked = commit("config.ts", "LEAK\n");
    stub("pnpm", "exit 1");
    const first = staticGates({ base: before, ci: "CI" });
    expect(first.status).toBe(1);
    expect(first.out).toContain(LEAKS_FOUND);

    // The fix removes the leaked credential from the working tree too, so the
    // whole-tree scan passes as well as the new commit range.
    commit("config.ts", "clean\n");
    stub("pnpm", "exit 0");
    expect(staticGates({ base: leaked, ci: "CI" })).toMatchObject({ status: 0 });
  });

  it("finds a secret in a file that is not in git yet", () => {
    installGitleaks();
    const base = commit(".gitignore", "node_modules\n");
    writeFileSync(path.join(root, "draft.ts"), "LEAK\n");
    const { status, out } = staticGates({ base });
    expect(status).toBe(1);
    expect(out).toContain(LEAKS_FOUND);
  });

  it("finds a credential that predates the scanned commit range, anywhere in the working tree", () => {
    installGitleaks();
    commit("old.ts", "LEAK\n");
    const base = commit(".gitignore", "node_modules\n");
    const { status, out } = staticGates({ base });
    expect(status).toBe(1);
    expect(out).toContain(LEAKS_FOUND);
  });

  it("keeps git-ignored local files out of the working-tree scan", () => {
    installGitleaks();
    const base = commit(".gitignore", "node_modules\n.env\n/tmp/\n");
    mkdirSync(path.join(root, "tmp"), { recursive: true });
    writeFileSync(path.join(root, ".env"), "LEAK=local\n");
    writeFileSync(path.join(root, "tmp", "leak.txt"), "LEAK\n");
    const { status, out } = staticGates({ base });
    expect(status).toBe(0);
    expect(out.split("\n")).not.toContain(LEAKS_FOUND);
  });

  it("is skipped on a machine that cannot download gitleaks, and the last line says so", () => {
    stub("curl", "exit 6");
    stub("gh", "exit 1");
    const base = commit(".gitignore", "node_modules\n");
    const { status, lastLine } = staticGates({ base });
    expect(status).toBe(0);
    expect(lastLine).toMatch(
      /^\d+ of \d+ static gates passed .*SKIPPED here, CI runs it: Secret scan \(gitleaks\)\.$/,
    );
  });

  it("fails in CI when gitleaks cannot be downloaded, as does any gate that did not run", () => {
    stub("curl", "exit 6");
    stub("gh", "exit 1");
    const base = commit(".gitignore", "node_modules\n");
    for (const ci of ["CI", "GITHUB_ACTIONS"] as const) {
      const { status, out } = staticGates({ base, ci });
      expect(status, ci).toBe(1);
      expect(out, ci).toContain("Secret scan (gitleaks) failed");
    }

    installGitleaks();
    stub("pnpm", "exit 75");
    expect(staticGates({ base, ci: "CI" }).out).toContain("Typecheck (server) failed");
  });
});
