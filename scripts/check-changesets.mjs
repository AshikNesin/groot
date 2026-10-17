#!/usr/bin/env node
// Changeset completeness gate.
//
// Groot ships a published kit (packages, apps/web/prisma, .groot) to child
// repositories. A branch that edits a managed surface without recording a
// changeset produces unversioned drift for every consumer, and the only
// remedy is a later backfill commit. This gate makes that a build failure
// instead of a convention.
//
// Rules:
//   1. A branch that changes files under packages/[pkg]/src, apps/web/prisma,
//      or .groot needs a changeset naming each affected package, or a
//      reviewed no-release reason file under .changeset/no-release/.
//   2. apps/web/prisma and .groot belong to the root "groot" package, so a
//      changeset naming "groot" covers them.
//   3. The release bot's own commits are exempt, because versioning PRs are
//      the output of this gate, not its input.
//
// A no-release reason file records why a change ships without a version bump
// (docs-only, internal refactor, test-only). It covers the whole branch, not
// one package: the review that accepted the reason is the record.
//
// Usage: pnpm check:changesets [--base <ref>] [--root <dir>]
// The base defaults to the merge-base with origin/main.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";

const ROOT_PACKAGE = "groot";
const RELEASE_BOTS = ["github-actions[bot]", "renovate[bot]"];
const BOT_EMAIL_SUFFIX = "@users.noreply.github.com";

// Path prefixes whose changes must be covered by a changeset.
const MANAGED_PREFIXES = ["packages/*/src", "apps/web/prisma", ".groot"];

export function matchesManagedPrefix(file) {
  return MANAGED_PREFIXES.some((prefix) => {
    const pattern = "^" + prefix.split("*").map(escapeRegex).join("[^/]+") + "(/|$)";
    return new RegExp(pattern).test(file);
  });
}

// Map a packages/[pkg]/src path to its npm package name from package.json.
// Files under apps/web/prisma or .groot map to the root package.
function packageNameFor(file, rootDir) {
  if (file.startsWith("apps/web/prisma") || file.startsWith(".groot/")) {
    return ROOT_PACKAGE;
  }
  const scopeDir = file.split("/")[1];
  if (!scopeDir) return null;
  const pkgJson = path.join(rootDir, "packages", scopeDir, "package.json");
  if (!existsSync(pkgJson)) return null;
  return JSON.parse(readFileSync(pkgJson, "utf8")).name ?? null;
}

// Package names released by one changeset file's frontmatter. Quotes are the
// changesets CLI's own output format; unquoted names are accepted too. A
// release line must name a bump kind, so prose that merely looks like YAML
// (the changesets README) does not register as coverage.
export function parseChangesetReleases(body) {
  const match = /^---\n([\s\S]*?)\n---/.exec(body);
  if (!match) return [];
  const names = [];
  for (const line of match[1].split("\n")) {
    const trimmed = line.trim();
    const quoted =
      /^'([^']+)':\s*(?:major|minor|patch)\s*$/.exec(trimmed) ??
      /^"([^"]+)":\s*(?:major|minor|patch)\s*$/.exec(trimmed);
    if (quoted) {
      names.push(quoted[1]);
      continue;
    }
    const bare = /^([@A-Za-z][^:\s]*):\s*(?:major|minor|patch)\s*$/.exec(trimmed);
    if (bare) names.push(bare[1]);
  }
  return names;
}

// True when a commit author is the release bot.
export function isReleaseBotCommit(commit) {
  const { name, email } = commit;
  if (RELEASE_BOTS.includes(name)) return true;
  return (
    (name === "github-actions" || name === "renovate") &&
    typeof email === "string" &&
    email.endsWith(BOT_EMAIL_SUFFIX)
  );
}

// The checkable state of one branch, pure over its inputs so the unit test
// can drive fixture diffs without spawning git for the package mapping.
export function collect(state) {
  const rootDir = state.rootDir ?? process.cwd();
  const changedManagedFiles = state.changedFiles.filter(matchesManagedPrefix);
  const managedPackages = new Set();
  for (const file of changedManagedFiles) {
    const name = packageNameFor(file, rootDir);
    if (name) managedPackages.add(name);
  }
  const coveredPackages = new Set();
  for (const entry of state.changesetFiles) {
    for (const name of parseChangesetReleases(entry.body)) {
      coveredPackages.add(name);
    }
  }
  return {
    managedPackages: [...managedPackages].sort(),
    coveredPackages: [...coveredPackages].sort(),
    reason: state.noReleaseReason ?? null,
    changedManagedFiles: [...changedManagedFiles].sort(),
  };
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function git(args, root) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function listChangesetFiles(root) {
  const dir = path.join(root, ".changeset");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .map((name) => ({ name, body: readFileSync(path.join(dir, name), "utf8") }));
}

// The earliest no-release reason file, or null. Any recorded, non-empty
// reason satisfies the gate for the branch that carries it.
function findNoReleaseReason(root) {
  const dir = path.join(root, ".changeset", "no-release");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort();
  if (files.length === 0) return null;
  const body = readFileSync(path.join(dir, files[0]), "utf8").trim();
  if (!body) return null;
  return `${files[0]}: ${body.split("\n")[0]}`;
}

// True when every commit in base..HEAD that touches a managed file is the
// release bot's own. One human commit touching the surface voids the skip.
function botOnlySurfaces(root, base, managedFiles) {
  const managed = new Set(managedFiles);
  const commits = git(["rev-list", `${base}..HEAD`], root)
    .split("\n")
    .filter(Boolean);
  return commits.every((sha) => {
    const touched = git(["diff-tree", "--no-commit-id", "--name-only", "-r", sha], root)
      .split("\n")
      .filter(Boolean);
    if (!touched.some((f) => managed.has(f))) return true;
    const [name, email] = git(["show", "-s", "--format=%an%n%ae", sha], root).split("\n");
    return isReleaseBotCommit({ name, email });
  });
}

// The verdict for one branch state, pure over collect()'s output. The
// release-bot exemption is layered on by run(), because it needs git.
export function evaluate(state) {
  if (state.managedPackages.length === 0) {
    return {
      status: 0,
      out: "changesets: no managed package surface changed; nothing to cover\n",
    };
  }
  if (state.reason) {
    return {
      status: 0,
      out:
        `changesets: no-release reason accepted (${state.reason})\n` +
        `  changed managed surface: ${state.managedPackages.join(", ")}\n`,
    };
  }
  const missing = state.managedPackages.filter((p) => !state.coveredPackages.includes(p));
  if (missing.length === 0) {
    return {
      status: 0,
      out: `changesets: ${state.managedPackages.join(", ")} covered\n`,
    };
  }
  return {
    status: 1,
    missing,
    err:
      `changesets: missing changeset for ${missing.join(", ")}\n` +
      `  changed managed files:\n` +
      state.changedManagedFiles.map((f) => `    ${f}\n`).join("") +
      `  run pnpm changeset, or record the reviewed reason under .changeset/no-release/ for a docs-only or internal change\n`,
  };
}

export function run({ base, root }) {
  const repoRoot = root ?? process.cwd();
  const diffBase = base ?? git(["merge-base", "origin/main", "HEAD"], repoRoot);
  const changedFiles = git(["diff", "--name-only", `${diffBase}...HEAD`], repoRoot)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const state = collect({
    rootDir: repoRoot,
    changedFiles,
    changesetFiles: listChangesetFiles(repoRoot),
    noReleaseReason: findNoReleaseReason(repoRoot),
  });
  const verdict = evaluate(state);
  if (verdict.status === 1 && botOnlySurfaces(repoRoot, diffBase, state.changedManagedFiles)) {
    return {
      status: 0,
      out:
        `changesets: skipping release-bot commits (exempt authors: ${RELEASE_BOTS.join(", ")})\n` +
        `  changed managed surface: ${state.managedPackages.join(", ")}\n`,
      state,
      base: diffBase,
    };
  }
  return { ...verdict, state, base: diffBase };
}

function flagValue(args, flag) {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
}

function invokedAsCli() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (invokedAsCli()) {
  const result = run({
    base: flagValue(process.argv.slice(2), "--base"),
    root: flagValue(process.argv.slice(2), "--root"),
  });
  if (result.out) process.stdout.write(result.out);
  if (result.err) process.stderr.write(result.err);
  process.exitCode = result.status;
}
