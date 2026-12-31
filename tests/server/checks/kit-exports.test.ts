import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { withRepoCopy } from "./repo-copy";

/**
 * Kit export guard (scripts/check-kit-exports.ts).
 *
 * A name or an entrypoint that any kit package loses against the merge base
 * must fail, unless main deprecated it and a changeset ships the removal in a
 * major. The explicit exports maps of @groot/ui and @groot/jobs must agree with
 * their source files.
 */

const repoRoot = process.cwd();
const SCRIPT = path.join("scripts", "check-kit-exports.ts");
// The guard has taken 66 s on a loaded machine.
const TIMEOUT = 300_000;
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
    "leaves a private *.internal module out of the public surface",
    () =>
      withRepoCopy((root) => {
        const explicit = path.join(root, "packages/ui/src/kit-guard-probe.internal.tsx");
        const wildcard = path.join(root, "packages/core/src/kit-guard-probe.internal.ts");
        fs.writeFileSync(explicit, "export const probe = 1;\n");
        fs.writeFileSync(wildcard, "export const kept = 1;\nexport const dropped = 2;\n");
        commitAll(root);

        // No exports entry is needed in an explicit map, and a name may go.
        fs.writeFileSync(wildcard, "export const kept = 1;\n");
        const run = runGuard(root, ["--base", "HEAD"]);
        expect(run.stderr).toBe("");
        expect(run.status).toBe(0);

        const manifest = path.join(root, "packages/ui/package.json");
        const json = JSON.parse(fs.readFileSync(manifest, "utf8"));
        json.exports["./probe"] = "./src/kit-guard-probe.internal.tsx";
        fs.writeFileSync(manifest, JSON.stringify(json, null, 2));
        const exported = runGuard(root, ["--base", "HEAD"]);
        expect(exported.status).toBe(1);
        expect(exported.stderr).toContain(
          '@groot/ui: exports entry "./probe" targets the private module packages/ui/src/kit-guard-probe.internal.tsx',
        );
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

        const unexplained = approve(barrel, { subpath: "@groot/ui/breadcrumb", reason: " " });
        expect(unexplained.status).toBe(1);
        expect(unexplained.stderr).toContain(
          'entry "BreadcrumbEllipsis" of @groot/ui/breadcrumb has no "reason"',
        );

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
    "fails for a name, a value or a module any package loses, unless main deprecated it and a changeset ships a major",
    () =>
      withRepoCopy((root) => {
        const encoding = "packages/core/src/utils/encoding.utils.ts";
        const encode = "export function utf8Encode(";
        edit(root, encoding, encode, `/** @deprecated Use \`TextEncoder\`. */\n${encode}`);
        commitAll(root);
        execFileSync("git", ["checkout", "-q", "-b", "work"], { cwd: root });
        const utils = "packages/shell/src/lib/utils.ts";
        edit(root, utils, "export function formatBytes(", "export function formatByteSize(");
        edit(root, utils, "export { cn }", "export type { cn }");
        edit(root, "packages/ai/src/index.ts", 'export * from "./prompt";\n', "");
        fs.rmSync(path.join(root, "packages/core/src/rate-limit/store.ts"));
        edit(root, encoding, encode, "export function toUtf8(");

        // Still imported as @groot/shell/lib/feedback, so not a removal.
        const feedback = path.join(root, "packages/shell/src/lib/feedback");
        fs.mkdirSync(feedback);
        fs.renameSync(`${feedback}.ts`, path.join(feedback, "index.ts"));

        const undeprecated = [
          ["@groot/ai", 'export "definePrompt"'],
          ["@groot/ai", 'export "PromptDefinition"'],
          ["@groot/core/rate-limit/store", "entrypoint"],
          ["@groot/shell/lib/utils", 'export "cn" as a value'],
          ["@groot/shell/lib/utils", 'export "formatBytes"'],
        ];
        const release = "a release that deprecates it";
        const major = (subpath: string) =>
          `a changeset with "${subpath.split("/").slice(0, 2).join("/")}": major`;
        const blocked = (stderr: string) =>
          [...stderr.matchAll(/^(.+?)(?: \(.*\))? is on \w{7} but gone now\. It needs (.+)\.$/gm)]
            .map(([, what, needs]) => `${what} needs ${needs}`)
            .sort();

        const noChangeset = runGuard(root, ["--base", "main"]);
        expect(noChangeset.status).toBe(1);
        expect(blocked(noChangeset.stderr)).toEqual(
          [
            ...undeprecated.map(
              ([subpath, what]) => `${subpath}: ${what} needs ${release} and ${major(subpath)}`,
            ),
            `@groot/core/utils/encoding.utils: export "utf8Encode" needs ${major("@groot/core")}`,
          ].sort(),
        );

        fs.mkdirSync(path.join(root, ".changeset"));
        fs.writeFileSync(
          path.join(root, ".changeset/removals.md"),
          '---\n"@groot/ai": major\n"@groot/core": major\n"@groot/shell": major\n---\n\nRemovals.\n',
        );
        const inMajor = runGuard(root, ["--base", "main"]);
        expect(inMajor.status).toBe(1);
        expect(blocked(inMajor.stderr)).toEqual(
          undeprecated.map(([subpath, what]) => `${subpath}: ${what} needs ${release}`).sort(),
        );

        // `utf8Encode` needs no entry: main deprecated it and the major ships it.
        fs.writeFileSync(
          path.join(root, "scripts/kit-export-removals.json"),
          JSON.stringify(
            undeprecated.map(([subpath, what]) => ({
              subpath,
              name: /"(.+)"/.exec(what)?.[1] ?? "*",
              reason: "Added after the last release.",
            })),
          ),
        );
        const approved = runGuard(root, ["--base", "main"]);
        expect(approved.stderr).toBe("");
        expect(approved.status).toBe(0);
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
