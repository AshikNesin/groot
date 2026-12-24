import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { withRepoCopy } from "./repo-copy";

/**
 * Kit export guard (scripts/check-kit-exports.ts).
 *
 * A name or an entrypoint that any kit package loses against the merge base
 * must fail until a changeset ships it in a major. The explicit exports maps of
 * @groot/ui and @groot/jobs must agree with their source files.
 */

const repoRoot = process.cwd();
const SCRIPT = path.join("scripts", "check-kit-exports.ts");
const TIMEOUT = 60_000;
const GIT_IDENTITY = [
  ["-c", "user.name=Dev"],
  ["-c", "user.email=dev@example.com"],
  ["-c", "commit.gpgsign=false"],
  ["-c", "core.hooksPath=/dev/null"],
].flat();

function runGuard(
  checkedRepo = repoRoot,
  args: string[] = [],
): {
  status: number | null;
  stdout: string;
  stderr: string;
} {
  const result = spawnSync("pnpm", ["exec", "tsx", path.join(checkedRepo, SCRIPT), ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: TIMEOUT,
  });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** Commits everything in the copy, so `--base HEAD` compares later edits with it. */
function commitAll(root: string): void {
  const git = (...args: string[]) => execFileSync("git", [...GIT_IDENTITY, ...args], { cwd: root });
  if (!fs.existsSync(path.join(root, ".git"))) {
    fs.writeFileSync(path.join(root, ".gitignore"), "node_modules\n");
    git("init", "-q", "-b", "main");
  }
  git("add", "-A");
  git("commit", "-q", "-m", "work");
}

function edit(root: string, file: string, from: string, to: string): void {
  const absolute = path.join(root, file);
  const original = fs.readFileSync(absolute, "utf8");
  expect(original).toContain(from);
  fs.writeFileSync(absolute, original.replace(from, to));
}

describe("kit exports guard", () => {
  it(
    "passes at head",
    () => {
      const run = runGuard();
      expect(run.stderr).toBe("");
      expect(run.status).toBe(0);
      expect(run.stdout).toContain("kit exports: no break without a major");
    },
    TIMEOUT,
  );

  it(
    "fails when a source module has no exports entry",
    () =>
      withRepoCopy((root) => {
        fs.writeFileSync(
          path.join(root, "packages/ui/src/kit-guard-probe.tsx"),
          "export function KitGuardProbe() {\n  return null;\n}\n",
        );
        const run = runGuard(root);
        expect(run.status).toBe(1);
        expect(run.stderr).toContain("kit-guard-probe");
      }),
    TIMEOUT,
  );

  it(
    "fails when a named export on the merge base is removed, unless the removal is approved",
    () =>
      withRepoCopy((root) => {
        commitAll(root);
        edit(root, "packages/ui/src/breadcrumb.tsx", "\n  BreadcrumbEllipsis,\n", "\n");

        const run = runGuard(root, ["--base", "HEAD"]);
        expect(run.status).toBe(1);
        expect(run.stderr).toContain('@groot/ui/breadcrumb: export "BreadcrumbEllipsis"');
        expect(run.stderr).toContain("deprecate it in a minor release");

        // A child project gets the kit by sync, removals included.
        const syncConfig = path.join(root, ".groot/boilerplate-sync.json");
        fs.mkdirSync(path.dirname(syncConfig));
        fs.writeFileSync(syncConfig, JSON.stringify({ boilerplate: { name: "groot" } }));
        fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "child" }));
        const inChild = runGuard(root, ["--base", "HEAD"]);
        expect(inChild.stderr).toBe("");
        expect(inChild.status).toBe(0);
        fs.rmSync(path.dirname(syncConfig), { recursive: true });
        fs.rmSync(path.join(root, "package.json"));

        const approve = (...entries: Record<string, string>[]) => {
          fs.writeFileSync(
            path.join(root, "scripts/kit-export-removals.json"),
            JSON.stringify(entries.map((e) => ({ name: "BreadcrumbEllipsis", reason: "t", ...e }))),
          );
          return runGuard(root, ["--base", "HEAD"]);
        };
        const barrel = { subpath: "@groot/ui" };

        const barrelOnly = approve(barrel);
        expect(barrelOnly.status).toBe(1);
        expect(barrelOnly.stderr).toContain('@groot/ui/breadcrumb: export "BreadcrumbEllipsis"');
        expect(barrelOnly.stderr).not.toContain('@groot/ui: export "BreadcrumbEllipsis"');

        const packageKeyed = approve(barrel, { package: "@groot/ui" });
        expect(packageKeyed.status).toBe(1);
        expect(packageKeyed.stderr).toContain("names no kit subpath");

        expect(approve(barrel, { subpath: "@groot/ui/breadcrumb" }).status).toBe(0);
        expect(approve(barrel, { subpath: "@groot/ui/breadcrumb", until: "99.0.0" }).status).toBe(
          0,
        );
        expect(
          approve(barrel, { subpath: "@groot/ui/breadcrumb", until: "2999-01-01" }).status,
        ).toBe(0);

        const shipped = approve(barrel, { subpath: "@groot/ui/breadcrumb", until: "0.1.0" });
        expect(shipped.status).toBe(1);
        expect(shipped.stderr).toContain(
          'entry "BreadcrumbEllipsis" of @groot/ui/breadcrumb expired at 0.1.0',
        );
        expect(shipped.stderr).toContain("delete the entry from scripts/kit-export-removals.json");

        const pastDate = approve(barrel, { subpath: "@groot/ui/breadcrumb", until: "2000-01-01" });
        expect(pastDate.status).toBe(1);
        expect(pastDate.stderr).toContain("expired at 2000-01-01 (today is");

        fs.writeFileSync(path.join(root, "scripts/kit-export-removals.json"), "[]");
        const missingBase = runGuard(root, ["--base", "origin/main"]);
        expect(missingBase.status).toBe(1);
        expect(missingBase.stderr).toBe(
          "Base ref origin/main is not in this clone. Fetch the base: `git fetch origin main:refs/remotes/origin/main` or set fetch-depth: 0 in CI.\n",
        );
      }),
    TIMEOUT * 4,
  );

  it(
    "fails for a name, a value or a module any package loses, until a changeset ships it in a major",
    () =>
      withRepoCopy((root) => {
        commitAll(root);
        execFileSync("git", ["checkout", "-q", "-b", "work"], { cwd: root });
        const utils = "packages/shell/src/lib/utils.ts";
        edit(root, utils, "export function formatBytes(", "export function formatByteSize(");
        edit(root, utils, "export { cn }", "export type { cn }");
        edit(root, "packages/ai/src/index.ts", 'export * from "./prompt";\n', "");
        fs.rmSync(path.join(root, "packages/core/src/rate-limit/store.ts"));
        const jwt = "packages/core/src/utils/jwt.utils.ts";
        edit(root, jwt, "export const generateToken =", "export const makeToken =");

        // Still imported as @groot/shell/lib/feedback, so not a removal.
        const feedback = path.join(root, "packages/shell/src/lib/feedback");
        fs.mkdirSync(feedback);
        fs.renameSync(`${feedback}.ts`, path.join(feedback, "index.ts"));

        const changeset = (releases: Record<string, string>) => {
          fs.mkdirSync(path.join(root, ".changeset"), { recursive: true });
          const lines = Object.entries(releases).map(([name, type]) => `"${name}": ${type}\n`);
          fs.writeFileSync(
            path.join(root, ".changeset/removals.md"),
            `---\n${lines.join("")}---\n\nRemovals.\n`,
          );
          commitAll(root);
        };
        const gone = (output: string) =>
          [...output.matchAll(/^(.+?)(?: \(.*\))? is on \w{7} but gone now\.$/gm)].map(
            ([, what]) => what,
          );
        const shell = [
          '@groot/shell/lib/utils: export "cn" as a value',
          '@groot/shell/lib/utils: export "formatBytes"',
        ];
        const ai = ['@groot/ai: export "definePrompt"', '@groot/ai: export "PromptDefinition"'];
        const core = ["@groot/core/rate-limit/store: entrypoint"];
        const deprecated = ['@groot/core/utils/jwt.utils: export "generateToken"'];

        const uncommitted = runGuard(root, ["--base", "main"]);
        expect(uncommitted.status).toBe(1);
        expect(gone(uncommitted.stderr).sort()).toEqual(
          [...ai, ...core, ...shell, ...deprecated].sort(),
        );

        changeset({ "@groot/shell": "major", "@groot/core": "major", "@groot/ai": "minor" });
        const aiMinor = runGuard(root, ["--base", "main"]);
        expect(aiMinor.status).toBe(1);
        expect(gone(aiMinor.stderr).sort()).toEqual(ai.sort());
        expect(aiMinor.stderr).toContain('a changeset with "@groot/ai": major');

        changeset({ "@groot/shell": "major", "@groot/core": "major", "@groot/ai": "major" });
        const major = runGuard(root, ["--base", "main"]);
        expect(major.stderr).toBe("");
        expect(major.status).toBe(0);
        expect(major.stdout).toContain("no release deprecated them first");
        expect(gone(major.stdout).sort()).toEqual([...ai, ...core, ...shell].sort());
      }),
    TIMEOUT * 2,
  );

  it(
    "fails when the exports map reintroduces a wildcard",
    () =>
      withRepoCopy((root) => {
        const manifest = path.join(root, "packages/jobs/package.json");
        const pkg = JSON.parse(fs.readFileSync(manifest, "utf8"));
        pkg.exports["./*"] = "./src/*";
        fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
        const run = runGuard(root);
        expect(run.status).toBe(1);
        expect(run.stderr).toContain('wildcard export "./*"');
      }),
    TIMEOUT,
  );
});
