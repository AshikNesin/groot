#!/usr/bin/env tsx
/**
 * Kit export guard. A package's public surface is every name of every module
 * its `exports` map reaches (scripts/lib/kit-surface.ts), so a wildcard entry
 * ("./*") makes each file under src public.
 *
 * - Removing or renaming an entrypoint or an exported name, or turning a value
 *   into a type, breaks the code that imports it. The export must already be
 *   `@deprecated` on the merge base, and this branch must add a changeset that
 *   names the package `major`.
 *   Groot answers for that when it releases the kit. A child project gets the
 *   kit by `pnpm groot:sync`, so its copy is not checked for removals: a sync
 *   across a major would list every one groot already approved.
 * - An `exports` entry whose target file does not exist is a broken subpath.
 * - EXPLICIT_MAPS packages list each entrypoint, so a new file is public only
 *   when someone adds its entry.
 * - A `*.internal.ts(x)` module is private to its package: no entry may target
 *   it, a wildcard entry skips it, and its names are free to change.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isChildProject, run as readChangesets } from "./check-changesets.mjs";
import {
  isPrivateModule,
  kitPackages,
  kitSurface,
  type KitPackage,
  type KitSurface,
} from "./lib/kit-surface";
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
    if (isPrivateModule(target)) {
      fail(
        `${name}: exports entry "${key}" targets the private module ${path.posix.join(dir, target)}. Rename the file without ".internal" to make it public, or export its names from a public module.`,
      );
    }
  }
  if (!EXPLICIT_MAPS.includes(name)) return;
  for (const key of Object.keys(exports).filter((k) => k.includes("*"))) {
    fail(`${dir}/package.json: wildcard export "${key}" — list entrypoints explicitly`);
  }
  const sources = files.filter((f) => /\.tsx?$/.test(f) && !isPrivateModule(f));
  for (const file of sources.filter((f) => !targets.has(f))) {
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
  // Through a file: tar can stop reading a pipe before the archive's padding
  // ends, and the write that is left fails with EPIPE.
  const archive = path.join(root, "packages.tar");
  try {
    execFileSync("git", ["archive", "-o", archive, commit, "packages"], { cwd: repoRoot });
    execFileSync("tar", ["-xf", archive, "-C", root]);
    return kitSurface(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/**
 * A removal that skips the deprecation and the major, because the export never
 * shipped in a release: export `name` of `subpath` (such as
 * "@groot/ui/breadcrumb"), or "*" for the whole subpath. `until` is the package
 * version ("2.0.0") or the date ("2027-01-31") from which the entry fails, so
 * it is deleted once the removal has shipped.
 */
type ApprovedRemoval = { subpath: string; name: string; reason?: string; until?: string };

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
    if (!entry.reason?.trim()) {
      fail(`${label} has no "reason". Say how you know that no release shipped the export.`);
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
  const blocked = removals.flatMap(({ subpath, what, deprecated }) => {
    const kitPackage = packageOf(subpath);
    const missing = [
      ...(deprecated ? [] : ["a release that deprecates it"]),
      ...(majors.includes(kitPackage) ? [] : [`a changeset with "${kitPackage}": major`]),
    ];
    if (missing.length === 0) return [];
    return `${subpath}: ${what} is on ${base.slice(0, 7)} but gone now. It needs ${missing.join(" and ")}.`;
  });
  if (blocked.length === 0) return;
  fail(
    `${blocked.join("\n")}\nRemoving or renaming a kit export breaks the code that imports it. Keep the old name, deprecate it in a minor release and remove it in the next major. Only an export that never shipped in a release can go in ${REMOVALS_FILE} instead, as {"subpath": "...", "name": "<the export, or * for a whole entrypoint>", "reason": "...", "until": "<the next version>"}.`,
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
