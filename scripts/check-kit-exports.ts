#!/usr/bin/env tsx
/**
 * Kit export guard. A package's public surface is every name of every module
 * its `exports` map reaches (scripts/lib/kit-surface.ts), so a wildcard entry
 * ("./*") makes each file under src public.
 *
 * - Removing or renaming an entrypoint or an exported name, or turning a value
 *   into a type, breaks the code that imports it. It needs a changeset, added
 *   by this branch, that names the package `major`.
 *   Groot answers for that when it releases the kit. A child project gets the
 *   kit by `pnpm groot:sync`, so its copy is not checked for removals: a sync
 *   across a major would list every one groot already approved.
 * - An `exports` entry whose target file does not exist is a broken subpath.
 * - EXPLICIT_MAPS packages list each entrypoint, so a new file is public only
 *   when someone adds its entry.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isChildProject, run as readChangesets } from "./check-changesets.mjs";
import { kitPackages, kitSurface, type KitPackage, type KitSurface } from "./lib/kit-surface";
import { mergeBase } from "./lib/merge-base.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REMOVALS_FILE = "scripts/kit-export-removals.json";
const EXPLICIT_MAPS = ["@groot/ui", "@groot/jobs"];
const { values: args } = parseArgs({
  options: { base: { type: "string", default: "origin/main" } },
});

let failed = false;
function fail(message: string): void {
  console.error(message);
  failed = true;
}

function checkExportsMap({ name, dir, exports, files }: KitPackage): void {
  const targets = new Set(Object.values(exports));
  for (const [key, target] of Object.entries(exports)) {
    if (!key.includes("*") && !files.includes(target)) {
      fail(`${name}: exports entry "${key}" targets missing file ${path.posix.join(dir, target)}`);
    }
  }
  if (!EXPLICIT_MAPS.includes(name)) return;
  for (const key of Object.keys(exports).filter((k) => k.includes("*"))) {
    fail(`${dir}/package.json: wildcard export "${key}" — list entrypoints explicitly`);
  }
  for (const file of files.filter((f) => /\.tsx?$/.test(f) && !targets.has(f))) {
    fail(`${name}: source ${path.posix.join(dir, file)} is targeted by no exports entry`);
  }
}

const packageOf = (subpath: string) => subpath.split("/").slice(0, 2).join("/");

function git(...gitArgs: string[]): string {
  return execFileSync("git", gitArgs, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function surfaceAt(commit: string): KitSurface {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-surface-"));
  try {
    const archive = execFileSync("git", ["archive", commit, "packages"], {
      cwd: repoRoot,
      maxBuffer: Infinity,
    });
    execFileSync("tar", ["-x", "-C", root], { input: archive });
    return kitSurface(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/**
 * One removal approved without a major: export `name` of `subpath` (such as
 * "@groot/ui/breadcrumb"), or "*" for the whole subpath. `until` is the package
 * version ("2.0.0") or the date ("2027-01-31") from which the entry fails, so
 * it is deleted once the removal has shipped.
 */
type ApprovedRemoval = { subpath: string; name: string; reason: string; until?: string };

const VERSION = /^\d+\.\d+\.\d+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const versionParts = (version: string) => version.split(/[.+-]/).slice(0, 3).map(Number);

function versionReached(current: string, until: string): boolean {
  const [now, end] = [versionParts(current), versionParts(until)];
  const differs = now.findIndex((part, i) => part !== end[i]);
  return differs === -1 || now[differs] > end[differs];
}

function readApprovedRemovals(packages: KitPackage[]): ApprovedRemoval[] {
  const file = path.join(repoRoot, REMOVALS_FILE);
  const approved: ApprovedRemoval[] = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : [];
  const today = new Date().toISOString().slice(0, 10);
  for (const entry of approved) {
    const label = `${REMOVALS_FILE}: entry "${entry.name}" of ${entry.subpath}`;
    const kitPackage = packages.find((p) => p.name === packageOf(entry.subpath ?? ""));
    if (!kitPackage) {
      fail(
        `${label} names no kit subpath. Key it by the public subpath that lost the export, such as "@groot/ui/breadcrumb".`,
      );
      continue;
    }
    const { until } = entry;
    if (until === undefined) continue;
    const { name, version } = kitPackage;
    let reached: string | null = null;
    if (VERSION.test(until)) {
      if (versionReached(version, until)) reached = `${name} is at ${version}`;
    } else if (DATE.test(until)) {
      if (today >= until) reached = `today is ${today}`;
    } else {
      fail(`${label} has "until": "${until}". Use a version (2.0.0) or a date (2027-01-31).`);
      continue;
    }
    if (reached) {
      fail(
        `${label} expired at ${until} (${reached}). The removal it approved has shipped: delete the entry from ${REMOVALS_FILE}.`,
      );
    }
  }
  return approved;
}

interface Removal {
  subpath: string;
  /** The lost export, or "*" when nothing resolves the subpath any more. */
  name: string;
  what: string;
  deprecated: boolean;
}

function findRemovals(base: KitSurface, head: KitSurface): Removal[] {
  return [...base].flatMap(([subpath, before]) => {
    const now = head.get(subpath);
    if (!now) {
      const names = [...before.keys()].join(", ");
      const deprecated = [...before.values()].every((e) => e.deprecated);
      return [{ subpath, name: "*", what: `entrypoint${names && ` (${names})`}`, deprecated }];
    }
    return [...before].flatMap(([name, { value, deprecated }]) => {
      const found = now.get(name);
      if (found && (found.value || !value)) return [];
      const what = found ? `export "${name}" as a value` : `export "${name}"`;
      return [{ subpath, name, what, deprecated }];
    });
  });
}

function checkRemovals(removals: Removal[], base: string, majors: string[]): void {
  const lines = (list: Removal[]) =>
    list.map((r) => `${r.subpath}: ${r.what} is on ${base.slice(0, 7)} but gone now.`).join("\n");
  const inMajor = (r: Removal) => majors.includes(packageOf(r.subpath));

  const rushed = removals.filter((r) => inMajor(r) && !r.deprecated);
  if (rushed.length > 0) {
    console.log(
      `${lines(rushed)}\nA changeset ships these in a major, but no release deprecated them first, so a child project gets no warning.`,
    );
  }

  const unapproved = removals.filter((r) => !inMajor(r));
  if (unapproved.length === 0) return;
  const packages = [...new Set(unapproved.map((r) => packageOf(r.subpath)))];
  const releases = packages.map((name) => `"${name}": major`).join(", ");
  fail(
    `${lines(unapproved)}\nRemoving or renaming a kit export breaks the code that imports it. Keep the old name and deprecate it in a minor release, or ship the removal in a major: add a changeset with ${releases}. An export that never shipped in a release can go in ${REMOVALS_FILE} instead, as {"subpath": "...", "name": "<the export, or * for a whole entrypoint>", "reason": "...", "until": "<the next version>"}.`,
  );
}

const packages = kitPackages(repoRoot);
for (const kitPackage of packages) checkExportsMap(kitPackage);

if (isChildProject(repoRoot)) {
  console.log("kit exports: synced from the boilerplate, so removed exports are checked there");
} else {
  let insideGit = false;
  try {
    insideGit = git("rev-parse", "--is-inside-work-tree").trim() === "true";
  } catch {
    console.log("kit exports: not a git checkout, so removed exports are not checked");
  }
  const approved = readApprovedRemovals(packages);
  if (insideGit) {
    const base = mergeBase(args.base!, repoRoot);
    const head = kitSurface(repoRoot);
    const removals = findRemovals(surfaceAt(base), head).filter(
      (r) => !approved.some((a) => a.subpath === r.subpath && a.name === r.name),
    );
    if (removals.length > 0) {
      const { state } = readChangesets({ base: args.base!, root: repoRoot });
      checkRemovals(removals, base, state.majorPackages);
    }
    const names = [...head.values()].reduce((sum, exports) => sum + exports.size, 0);
    console.log(
      `kit exports: ${names} names of ${head.size} subpaths in ${packages.length} packages`,
    );
  }
}

if (failed) process.exit(1);
console.log("kit exports: no break without a major");
