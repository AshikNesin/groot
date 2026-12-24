#!/usr/bin/env tsx
/**
 * Checks-coverage guard for the declared test ownership in
 * `.groot/lib/patterns.ts` (TEST_AREA_OWNERSHIP).
 *
 * Catches the two ways that map silently stops guarding:
 *
 *  1. An owned source root stops existing (renamed or deleted), so the map
 *     claims ownership of source that is no longer there.
 *  2. A declared test area stops existing or holds no tests. A renamed test
 *     area silently unschedules every suite under it — those tests fall to
 *     drift in sync — and nothing turns red.
 *
 * It also holds every check to one list, `scripts/gates.mjs`, so a local
 * `pnpm verify` and CI can't drift apart:
 *
 *  3. `pnpm verify` runs that list. The Tests workflow runs `pnpm verify` once,
 *     and no other step runs a check. In groot nothing runs after it either.
 *  4. Every `check:*` and `typecheck:*` package script is a gate.
 *
 * Usage:  tsx scripts/check-checks-coverage.ts
 * Exit:   0 = covered, 1 = stale ownership entry or a check outside the gates.
 */
import { readdirSync, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { load as loadYaml } from "js-yaml";
import micromatch from "micromatch";
import { loadConfig } from "../.groot/lib/config";
import { ownedSourceRootsForTests, TEST_AREA_OWNERSHIP } from "../.groot/lib/patterns";
import { isChildProject } from "./check-changesets.mjs";
import { gates } from "./gates.mjs";

const ROOT = new URL("..", import.meta.url).pathname;

const { additional_exclusions } = await loadConfig(ROOT);
const excludedFromSync = (dirOrRoot: string) =>
  micromatch.isMatch(dirOrRoot.replace(/\/\*\*$/, ""), additional_exclusions);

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
  kind:
    | "root-missing"
    | "area-missing"
    | "area-empty"
    | "verify-not-the-gates"
    | "gates-not-in-ci"
    | "check-outside-gates"
    | "script-not-a-gate";
  detail: string;
}

const failures: Failure[] = [];

// --- 1. Owned source roots (what the synced test areas own) exist. --------
const ownedRoots = ownedSourceRootsForTests().filter((root) => !excludedFromSync(root));
for (const root of ownedRoots) {
  const dir = root.replace(/\/\*\*$/, "");
  if (expandRoot(dir).length === 0) {
    failures.push({
      kind: "root-missing",
      detail: `Owned source root "${root}" (from .groot/lib/patterns.ts TEST_AREA_OWNERSHIP) matches no directory on disk. Update the ownership map.`,
    });
  }
}

// --- 2. Every declared ownership area exists on disk and holds at least one
// test. Counting a test file (not "any file") keeps an area from being kept
// alive by its setup files alone.
function countTestFiles(dir: string): number {
  let count = 0;
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (entry.isDirectory()) {
      count += countTestFiles(join(dir, entry.name));
    } else if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) {
      count += 1;
    }
  }
  return count;
}

const areas = Object.keys(TEST_AREA_OWNERSHIP).filter((area) => !excludedFromSync(area));
for (const area of areas) {
  if (!existsSync(join(ROOT, area))) {
    failures.push({
      kind: "area-missing",
      detail: `Declared test area "${area}" does not exist on disk. Rename or remove it in .groot/lib/patterns.ts TEST_AREA_OWNERSHIP — until then every suite under it classifies as drift in sync.`,
    });
    continue;
  }
  const tests = countTestFiles(area);
  if (tests === 0) {
    failures.push({
      kind: "area-empty",
      detail: `Declared test area "${area}" holds no test files. An area with no tests cannot own synced source; remove it from TEST_AREA_OWNERSHIP or add its suite.`,
    });
  }
}

// --- 3. The Tests workflow runs `pnpm verify`, which runs every gate. -------
const WORKFLOW = ".github/workflows/test.yml";
const VERIFY = "pnpm verify";
const GATES = "scripts/gates.mjs";
const CHECK =
  /\btsc\b|scripts\/check-[\w-]+|db:generate|\bpnpm (?:(?:check|typecheck|verify)[\w:-]*|(?:test|test:client|build)(?![\w:-]))/;
// A child project gets the gate list by sync, so a step of its own has to live
// in its workflow.
const ownsGates = !isChildProject(ROOT);

const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  scripts: Record<string, string>;
};
if (scripts.verify !== `node ${GATES}`) {
  failures.push({
    kind: "verify-not-the-gates",
    detail: `package.json script "verify" is \`${scripts.verify}\`. Set it to \`node ${GATES}\`, so \`${VERIFY}\` runs every gate.`,
  });
}

interface WorkflowStep {
  name?: string;
  run?: string;
}
const workflow = loadYaml(readFileSync(join(ROOT, WORKFLOW), "utf8")) as {
  jobs: Record<string, { steps?: WorkflowStep[] }>;
};
let verifySteps = 0;
for (const job of Object.values(workflow.jobs)) {
  let verified = false;
  for (const { name, run } of job.steps ?? []) {
    if (run === undefined) continue;
    if (run.trim() === VERIFY) {
      verified = true;
      verifySteps += 1;
      continue;
    }
    const check = run.match(CHECK)?.[0];
    if (!check && !(verified && ownsGates)) continue;
    failures.push({
      kind: "check-outside-gates",
      detail: `${WORKFLOW} step "${name ?? run}" ${check ? `runs \`${check}\`` : `runs after \`${VERIFY}\``}, so \`${VERIFY}\` can pass locally and CI still fail. Make it a gate in ${GATES} and delete the step. A step that only prepares the runner goes before \`${VERIFY}\`.`,
    });
  }
}
if (verifySteps !== 1) {
  failures.push({
    kind: "gates-not-in-ci",
    detail: `${WORKFLOW} has ${verifySteps} steps running \`${VERIFY}\`. It needs exactly one, so CI runs every gate in ${GATES}.`,
  });
}

// --- 4. Every check script is a gate. --------------------------------------
// `pnpm run --if-present x` runs script x, like `pnpm x`.
const gateCommands = gates.flatMap((gate) =>
  typeof gate.run === "string" ? [gate.run.replace(/^pnpm run (--if-present )?/, "pnpm ")] : [],
);
for (const script of Object.keys(scripts)) {
  if (!/^(check|typecheck):/.test(script)) continue;
  if (
    !gateCommands.some((command) => command.split(" ").slice(0, 2).join(" ") === `pnpm ${script}`)
  ) {
    failures.push({
      kind: "script-not-a-gate",
      detail: `package.json script "${script}" is not a gate, so neither CI nor \`${VERIFY}\` runs it. Add { name, run: "pnpm ${script}" } to ${GATES}.`,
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
  `✓ Checks covered: ${areas.length} declared test areas ` +
    `owning ${ownedRoots.length} source roots, all present on disk; ` +
    `${gates.length} gates, all run by \`${VERIFY}\` in ${WORKFLOW}.`,
);
process.exit(0);
