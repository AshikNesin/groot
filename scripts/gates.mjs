// Every check the Tests workflow runs. The workflow only prepares the runner
// and runs `pnpm verify`, so a gate added here runs locally and in CI.
//
// Usage: node scripts/gates.mjs [--static]

import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const MIGRATIONS_DIR = "apps/web/drizzle";

const staticGates = [
  // First, so it runs on every push. The scan covers only the commits a push
  // adds, so a push that stopped at an earlier gate would never be scanned.
  { name: "Secret scan (gitleaks)", run: "bash scripts/secret-scan.sh" },
  { name: "Typecheck (server)", run: "pnpm exec tsrs --noEmit --fast" },
  { name: "Typecheck (client)", run: "pnpm typecheck:client" },
  { name: "Typecheck (e2e tests)", run: "pnpm typecheck:e2e" },
  { name: "Typecheck coverage", run: "pnpm exec tsx scripts/check-typecheck-coverage.ts" },
  { name: "Typecheck kit consumers", run: "pnpm typecheck:kit" },
  // A child's own tsconfigs (e.g. a Workers test suite); groot defines none.
  { name: "Typecheck (app projects)", run: "pnpm run --if-present typecheck:app" },
  {
    name: "Kit export guard",
    run: "pnpm exec tsx scripts/check-kit-exports.ts --base origin/${GITHUB_BASE_REF:-main}",
  },
  { name: "Changeset gate", run: "pnpm check:changesets --base origin/${GITHUB_BASE_REF:-main}" },
  { name: "Checks coverage", run: "pnpm check:coverage" },
  { name: "Lint & format check", run: "pnpm check" },
  { name: "Doc references", run: "pnpm check:doc-refs" },
  { name: "Action pinning", run: "pnpm check:action-pinning" },
  { name: "Rule table", run: "pnpm exec tsx scripts/check-rule-table.ts" },
  {
    name: "Server routes match wrangler.jsonc",
    run: "pnpm exec tsx scripts/check-server-routes.ts",
  },
  {
    name: "Env keys are in .env.example",
    run: "pnpm exec tsx scripts/check-env-example.ts",
  },
  { name: "Dead code", run: "pnpm check:dead" },
  { name: "Design tokens", run: "pnpm check:tokens" },
  { name: "pnpm policy", run: "pnpm check:pnpm-policy" },
  { name: "Migrations are up to date with the schema", run: migrationsMatchSchema },
  {
    name: "Applied migrations unchanged",
    run: "pnpm check:migrations-immutable --base origin/${GITHUB_BASE_REF:-main}",
  },
  // The slowest gate, so it runs once the quick ones pass.
  { name: "Child project", run: "pnpm exec tsx scripts/check-child-project.ts" },
];

// Vitest lets a stray `it.only` through unless `CI` is set.
const testGates = [
  { name: "Server tests", run: "CI=true pnpm test" },
  { name: "Client tests", run: "CI=true pnpm test:client" },
];

// Each one after the build reads what the build wrote.
const buildGates = [
  // Any other NODE_ENV puts React's development build in dist/client.
  { name: "Build (client + Node server)", run: "NODE_ENV=production pnpm build" },
  { name: "Runtime dependency closure", run: "pnpm check:closure" },
  { name: "Workers bundle (wrangler dry run)", run: "pnpm check:worker" },
  { name: "Pruned production boot", run: "pnpm check:boot" },
];

export const gates = [...staticGates, ...testGates, ...buildGates];

// The exit code of a gate this machine cannot run. CI runs every gate, so there
// it is a failure.
const CANNOT_RUN = 75;

// The same for every run, so a shell setting cannot make a gate pass here and
// fail in CI.
const env = { ...process.env, NODE_ENV: "test" };

const sh = (command) => spawnSync(command, { shell: true, stdio: "inherit", env }).status;

function readTree(dir) {
  return new Map(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return [file, readFileSync(file, "utf8")];
      }),
  );
}

function restoreTree(dir, before) {
  const after = readTree(dir);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
    (file) => before.get(file) !== after.get(file),
  );
  for (const file of changed) {
    if (before.has(file)) writeFileSync(file, before.get(file));
    else unlinkSync(file);
  }
  return changed;
}

function migrationsMatchSchema() {
  const before = readTree(MIGRATIONS_DIR);
  const generated = sh("pnpm db:generate --name ci-check") === 0;
  const changed = restoreTree(MIGRATIONS_DIR, before);
  if (!generated) return 1;
  if (changed.length === 0) return 0;
  console.error(
    `Schema changed without a migration. Run 'pnpm db:generate' and commit ${MIGRATIONS_DIR}.`,
  );
  for (const file of changed) console.error(`  ${file}`);
  return 1;
}

const secondsSince = (started) => ((performance.now() - started) / 1000).toFixed(1);

function runGates(list, label) {
  const inActions = process.env.GITHUB_ACTIONS === "true";
  const inCi = inActions || process.env.CI === "true";
  const begun = performance.now();
  const skipped = [];
  for (const gate of list) {
    console.log(inActions ? `::group::${gate.name}` : `\n▶ ${gate.name}`);
    const started = performance.now();
    const status = typeof gate.run === "function" ? gate.run() : sh(gate.run);
    const seconds = secondsSince(started);
    if (inActions) console.log("::endgroup::");
    if (status === CANNOT_RUN && !inCi) {
      console.log(`- ${gate.name} SKIPPED. CI runs it.`);
      skipped.push(gate.name);
      continue;
    }
    if (status !== 0) {
      const rerun = typeof gate.run === "string" ? ` Rerun it alone with: ${gate.run}` : "";
      console.error(`${inActions ? "::error::" : ""}✗ ${gate.name} failed (${seconds}s).${rerun}`);
      process.exit(1);
    }
    console.log(`✓ ${gate.name} (${seconds}s)`);
  }
  const passed = list.length - skipped.length;
  const note = skipped.length > 0 ? ` SKIPPED here, CI runs it: ${skipped.join(", ")}.` : "";
  console.log(`\n${passed} of ${list.length} ${label} passed (${secondsSince(begun)}s).${note}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--static")) runGates(staticGates, "static gates");
  else runGates(gates, "gates");
}
