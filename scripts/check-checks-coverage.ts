#!/usr/bin/env tsx
/**
 * Checks-coverage guard.
 *
 * Catches the two ways a root check silently stops guarding:
 *
 *  1. A new check (or a new package) appears, and its source list is
 *     hand-maintained in a script and duplicated in workflow `paths` filters.
 *     Both copies drift; this script fails when they disagree.
 *  2. A directory referenced by a workflow `paths` filter stops existing
 *     (renamed or deleted), so the job stops being scheduled for the very
 *     changes it guards, and nobody notices because nothing turns red.
 *
 * The source roots come from one ownership map (`.groot/lib/patterns.ts`):
 * the UI roots the token checker scans, and the source roots the synced test
 * areas own. Adding a new package source root to the map is the single edit
 * that updates the token checker, the workflow filters, and this check
 * together.
 *
 * Usage:  tsx scripts/check-checks-coverage.ts
 * Exit:   0 = covered, 1 = coverage gap or stale workflow reference.
 */
import { readdirSync, existsSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { uiSourceRoots, ownedSourceRootsForTests } from "../.groot/lib/patterns";

const ROOT = new URL("..", import.meta.url).pathname;

/** Expand a root pattern (may contain one `*` segment) to the dirs that exist. */
function expandRoot(root: string): string[] {
  if (!root.includes("*")) return existsSync(join(ROOT, root)) ? [root] : [];
  const parts = root.split("/");
  const starAt = parts.indexOf("*");
  const base = join(ROOT, ...parts.slice(0, starAt));
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((entry) => statSync(join(base, entry)).isDirectory())
    .map((entry) => [...parts.slice(0, starAt), entry, ...parts.slice(starAt + 1)].join("/"))
    .filter((dir) => existsSync(join(ROOT, dir)));
}

interface Failure {
  kind: "stale-filter-dir" | "filter-misses-root" | "root-missing";
  detail: string;
}

const failures: Failure[] = [];

// --- 1. Every UI source root exists on disk and is covered by the workflow
// path filters of the token check. -----------------------------------------
const uiRoots = uiSourceRoots();
for (const root of uiRoots) {
  const dirs = expandRoot(root);
  if (dirs.length === 0) {
    failures.push({
      kind: "root-missing",
      detail: `UI source root "${root}" (from .groot/lib/patterns.ts uiSourceRoots) matches no directory on disk. Update the map or restore the directory.`,
    });
  }
}

/** Workflow `paths` filters of the token check, parsed from the workflow file. */
function readTokenWorkflowPaths(): string[] {
  const file = join(ROOT, ".github/workflows/check-design-tokens.yml");
  const text = readFileSync(file, "utf-8");
  const paths: string[] = [];
  // `paths:` blocks appear once per trigger; collect every `- "..."` entry
  // that follows a `paths:` key until a non-list line.
  let inPaths = false;
  for (const raw of text.split("\n")) {
    if (/^\s*paths:\s*$/.test(raw)) {
      inPaths = true;
      continue;
    }
    if (inPaths) {
      const m = raw.match(/^\s+-\s+['"]?([^'"\s]+)['"]?\s*$/);
      if (m) {
        paths.push(m[1]);
        continue;
      }
      inPaths = false;
    }
  }
  return [...new Set(paths)].sort();
}

const workflowPaths = readTokenWorkflowPaths();
for (const root of uiRoots) {
  if (!workflowPaths.includes(`${root}/**`)) {
    failures.push({
      kind: "filter-misses-root",
      detail: `UI source root "${root}" is missing from the check-design-tokens.yml path filters. The job will not run for changes in this root. Add "${root}/**" to both the push and pull_request paths.`,
    });
  }
}

// Every directory referenced by the token workflow's filters must exist on
// disk. A renamed or deleted directory leaves a filter that never matches,
// so the check stops being scheduled exactly where it is needed most.
const checkedDirs = workflowPaths.filter((p) => p.endsWith("/**")).map((p) => p.slice(0, -3));
for (const dir of checkedDirs) {
  if (expandRoot(dir).length === 0) {
    failures.push({
      kind: "stale-filter-dir",
      detail: `Workflow path filter "${dir}/**" matches no directory. Rename or delete the stale entry in .github/workflows/check-design-tokens.yml.`,
    });
  }
}

// --- 2. Owned source roots (what the synced test areas own) exist. --------
for (const root of ownedSourceRootsForTests()) {
  const dir = root.replace(/\/\*\*$/, "");
  if (expandRoot(dir).length === 0) {
    failures.push({
      kind: "root-missing",
      detail: `Owned source root "${root}" (from .groot/lib/patterns.ts TEST_AREA_OWNERSHIP) matches no directory on disk. Update the ownership map.`,
    });
  }
}

// --- Report. --------------------------------------------------------------
if (failures.length > 0) {
  console.error(
    `❌ Checks-coverage failed (${failures.length} gap${failures.length === 1 ? "" : "s"}):\n`,
  );
  for (const f of failures) {
    console.error(`  [${f.kind}] ${f.detail}`);
  }
  process.exit(1);
}

console.log(
  `✓ Checks covered: ${uiRoots.length} UI roots scanned by the token check, ` +
    `${workflowPaths.length} workflow path entries, all referencing existing directories.`,
);
process.exit(0);
