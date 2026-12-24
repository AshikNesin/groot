#!/usr/bin/env tsx
/**
 * Fails when this tree would break a child project after `pnpm groot:sync`.
 *
 * It builds a child in a temp dir: the files that groot's last X.0.0 release
 * synced, plus a small app of its own that shares nothing with groot's todo
 * demo. The child then upgrades to the working tree and runs its own static
 * gates and the synced tests. A failure here means that a synced file needs one
 * that does not sync, or assumes that it runs in groot. Last, one of its features
 * is made public by mistake, and its tests have to fail.
 *
 * The upgrade is the one that groot-sync.yml makes: two syncs, each with the
 * engine the child has and in a fresh clone of it. The first runs the release's
 * engine, which ignores a path that is new in SYNC_PATTERNS. The second runs
 * this tree's, which has to notice what the first left behind.
 *
 * Usage: pnpm exec tsx scripts/check-child-project.ts [--keep]
 * With --keep, the child stays on disk and the last line names it.
 */
import { spawn } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { categorizeFile } from "../.groot/lib/patterns";
import { isChildProject } from "./check-changesets.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FEATURE = "apps/web/src/server/drawers.feature.ts";
const TEST = "tests/server/app/notes.test.ts";

/**
 * Every file the child owns, besides its manifest, lockfile and sync state. It
 * departs from groot wherever a child may: its config, its schema, and an app
 * that mounts no kit route, one of its own by hand and one as a feature.
 * `startWebApp()` and `openDatabase()` are the two names that synced files call
 * in a project's own code. The test helpers export what the v3 template's do,
 * and the child's one test uses only some of it.
 */
const CHILD_FILES: Record<string, string> = {
  "AGENTS.md": `# child agent index

## Rules and their enforcers

| Rule                 | Enforcer          |
| -------------------- | ----------------- |
| No unused note code. | \`pnpm check:dead\` |
`,
  "apps/web/index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Child</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client/main.tsx"></script>
  </body>
</html>
`,
  "apps/web/src/client/main.tsx": `import { createRoot } from "react-dom/client";
import { Text } from "@groot/ui/typography";
import "@groot/shell/index.css";

createRoot(document.getElementById("root")!).render(<Text variant="title">Notes</Text>);
`,
  "apps/web/src/server/app.ts": `import { createApp, type CreateAppOptions } from "@groot/core/app";
import { bootstrap, type BootstrapOptions } from "@groot/core/bootstrap";
import { db } from "@groot/core/database";
import { ok } from "@groot/core/utils/api-response.utils";
import { appConfig } from "./config";
import { notes } from "./db/schema";
import { drawersFeature } from "./drawers.feature";

export function startWebApp(runtime: Omit<BootstrapOptions, "config">) {
  bootstrap({ ...runtime, config: appConfig });
  return createWebApp();
}

export function createWebApp(options: Omit<CreateAppOptions, "routes"> = {}) {
  return createApp({
    ...options,
    features: [drawersFeature],
    routes(app) {
      app.get("/api/v1/notes", async (c) => ok(c, await db.select().from(notes)));
    },
  });
}
`,
  [FEATURE]: `import { Hono } from "hono";
import { defineFeature } from "@groot/core/feature";
import type { AppEnv } from "@groot/core/types";
import { ok } from "@groot/core/utils/api-response.utils";

export const drawersFeature = defineFeature({
  name: "drawers",
  access: "session",
  base: "/drawers",
  routes: new Hono<AppEnv>().get("/by/:label{[a-z]+}", (c) => ok(c, c.req.param("label"))),
});
`,
  "apps/web/src/server/config.ts": `import { defineConfig } from "@groot/core/config";

export const appConfig = defineConfig({
  app: { name: "Child" },
  auth: { passwordIterations: 50_000 },
  jobs: { batchSize: 2, keepCompletedDays: 30, retryLimit: 1 },
  mcp: { path: "/tools" },
  passkey: { rpName: "Child" },
  rateLimits: { auth: { max: 5 } },
  trustedProxies: ["10.0.0.0/8"],
});
`,
  "apps/web/src/server/db/node.ts": `import path from "node:path";
import { createSqliteDb } from "@groot/core/database/node";

export function openDatabase(url: string) {
  return createSqliteDb(url, { migrationsFolder: path.resolve("apps/web/drizzle") });
}
`,
  "apps/web/src/server/db/schema.ts": `import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  body: text("body").notNull(),
});

export * from "@groot/core/database/schema";
export * from "@groot/jobs/server/schema";
`,
  "apps/web/src/server/entry.node.ts": `import { serve } from "@hono/node-server";
import { config } from "@groot/core/config";
import { startWebApp } from "./app";
import { openDatabase } from "./db/node";

const app = startWebApp({ env: process.env, db: (env) => openDatabase(env.DATABASE_URL) });

serve({ fetch: app.fetch, port: config.app.port });
`,
  [TEST]: `import { expect, it } from "vite-plus/test";
import { api, createTestApp } from "../helpers";

it("lists the child's notes to anyone, and its drawers to a signed-in user", async () => {
  const app = createTestApp();
  expect((await api(app, "/api/v1/notes")).body).toEqual({ success: true, data: [] });
  expect((await api(app, "/api/v1/drawers/by/work")).status).toBe(401);
});
`,
  "tests/server/helpers.ts": `import type { Hono } from "hono";
import type { CreateAppOptions } from "@groot/core/app";
import * as authService from "@groot/core/auth/auth.service";
import { setConfig, type AppConfig, type DeepPartial } from "@groot/core/config";
import { env } from "@groot/core/env";
import type { AppEnv } from "@groot/core/types";
import { createWebApp } from "../../apps/web/src/server/app";
import { appConfig } from "../../apps/web/src/server/config";

export type TestApp = Hono<AppEnv>;

export function createTestApp(options: Omit<CreateAppOptions, "routes"> = {}): TestApp {
  return createWebApp(options);
}

export function setAppConfig(overrides: DeepPartial<AppConfig> = {}): void {
  setConfig((e) => ({
    ...(typeof appConfig === "function" ? appConfig(e) : appConfig),
    ...overrides,
  }));
}

export interface JsonResponse<T = unknown> {
  status: number;
  body: { success: boolean; data?: T };
}

export async function api<T = unknown>(app: TestApp, path: string): Promise<JsonResponse<T>> {
  const response = await app.request(path);
  return { status: response.status, body: (await response.json()) as JsonResponse<T>["body"] };
}

export async function signIn(email: string) {
  return authService.createUser({ email, password: "correct horse battery", name: "Test User" });
}

export const adminHeaders = () => ({ "x-admin-auth-key": env.ADMIN_AUTH_KEY });
`,
};

/** This process's env without what ties git and the gates to groot's checkout and CI run. */
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^(GIT|GITHUB|SECRET_SCAN)_/.test(name)),
);

interface Result {
  passed: boolean;
  output: string;
}

/** Aborted by Ctrl-C or a kill, so the running steps stop and the temp folder still goes. */
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stop.abort());

/** Each step is a process group of its own, because pnpm leaves its children running when killed. */
function run(cwd: string, command: string, args: string[]): Promise<Result> {
  return new Promise((resolve) => {
    if (stop.signal.aborted) return resolve({ passed: false, output: "stopped" });
    const child = spawn(command, args, {
      cwd,
      env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const kill = () => child.pid && process.kill(-child.pid);
    stop.signal.addEventListener("abort", kill);
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ passed: false, output: `${output}${error.message}` }));
    child.on("close", (code) => {
      stop.signal.removeEventListener("abort", kill);
      resolve({ passed: code === 0, output });
    });
  });
}

/** Runs a step the child cannot do without and returns its trimmed output. */
async function must(cwd: string, command: string, ...args: string[]): Promise<string> {
  const { passed, output } = await run(cwd, command, args);
  if (!passed) throw new Error(`${command} ${args.join(" ")} failed in ${cwd}\n${output}`);
  return output.trim();
}

/**
 * The static gates run beside the tests and slow them down, so a test gets time
 * and a retry. A break that a sync brings repeats, and groot's own run of these
 * tests has no retry.
 */
const PATIENT = ["--testTimeout=60000", "--retry=2"];

const IDENTITY = ["-c", "user.name=groot", "-c", "user.email=groot@localhost"];

async function commitAll(repo: string, message: string): Promise<void> {
  await must(repo, "git", "add", "-A");
  await must(repo, "git", ...IDENTITY, "commit", "--quiet", "--no-verify", "-m", message);
}

/**
 * A groot remote with two commits: the last `X.0.0` release, then the working
 * tree as it stands, uncommitted changes included. A child can lag that far,
 * and a gate that compares with its main sees the whole gap. The remote borrows
 * this checkout's objects and writes its own, so nothing is added to the
 * checkout.
 */
async function createGrootRemote(dir: string): Promise<string> {
  await must(root, "git", "init", "--quiet", "--initial-branch=main", dir);
  const objects = path.resolve(root, await must(root, "git", "rev-parse", "--git-path", "objects"));
  writeFileSync(path.join(dir, ".git/objects/info/alternates"), `${objects}\n`);

  const pickaxe = '-G^  "version": "[0-9]+\\.0\\.0"';
  const log = await must(root, "git", "log", "-2", "--format=%H", pickaxe, "--", "package.json");
  // The newer of the two commits left the X.0.0 version, the older one released it.
  const [, release] = log.split("\n");
  if (!release) throw new Error("no X.0.0 release in this history: run `git fetch --unshallow`");
  await must(dir, "git", "read-tree", release);
  await must(dir, "git", ...IDENTITY, "commit", "--quiet", "-m", "groot at an old release");
  const base = await must(dir, "git", "rev-parse", "HEAD");
  const gitDir = ["--git-dir", path.join(dir, ".git"), "--work-tree", root];
  await must(root, "git", ...gitDir, "add", "-A");
  await must(dir, "git", ...IDENTITY, "commit", "--quiet", "--allow-empty", "-m", "working tree");
  return base;
}

/** A project that last synced at `base` and holds only synced files and its own. */
async function createChild(dir: string, groot: string, base: string): Promise<void> {
  const synced = (await must(groot, "git", "ls-tree", "-r", "--name-only", base))
    .split("\n")
    .filter((file) => categorizeFile(file, []).action === "sync");
  const archive = `${dir}.tar`;
  await must(groot, "git", "archive", "--output", archive, base, "--", ...synced);
  await must(root, "git", "init", "--quiet", "--initial-branch=main", dir);
  await must(dir, "tar", "-xf", archive);
  const write = (file: string, content: string) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  };
  for (const [file, content] of Object.entries(CHILD_FILES)) write(file, content);
  const manifest = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  write("package.json", `${JSON.stringify({ ...manifest, name: "child" }, null, 2)}\n`);
  write(
    ".groot/boilerplate-sync.json",
    `${JSON.stringify(
      {
        boilerplate: { name: "groot", repo: `file://${groot}` },
        last_sync: { commit: base, date: "2026-01-01T00:00:00Z" },
        additional_exclusions: [],
      },
      null,
      2,
    )}\n`,
  );
  // A real child refreshes its own lockfile after a sync. Its dependencies are
  // groot's here, so groot's lockfile is that result without the network.
  copyFileSync(path.join(root, "pnpm-lock.yaml"), path.join(dir, "pnpm-lock.yaml"));
  await commitAll(dir, "child at its last sync");
}

/**
 * Clones `from` and syncs there, as groot-sync.yml does. A clone has no
 * `refs/groot/baseline`, so the engine works from committed files alone.
 */
async function syncInFreshClone(from: string, dir: string): Promise<void> {
  await must(root, "git", "clone", "--quiet", from, dir);
  const tsx = path.join(root, "node_modules/.bin/tsx");
  await must(dir, tsx, ".groot/sync.ts", "apply", "--skip-conflicts");
  const report = readFileSync(path.join(dir, ".groot/sync-report.json"), "utf8");
  // An old engine reports nothing as unconfirmed.
  const { conflicts, binaryConflicts, unconfirmed = [] } = JSON.parse(report);
  const open = [
    ...conflicts.map((c: { file: string }) => c.file),
    ...binaryConflicts,
    ...unconfirmed,
  ];
  if (open.length > 0) {
    throw new Error(`the child changed no synced file, but a person must check ${open.join(", ")}`);
  }
  await commitAll(dir, "sync groot");
}

/** The secret scan gate downloads gitleaks once per checkout, so the child takes groot's copy. */
function shareGitleaks(child: string): void {
  const cache = path.join(root, "node_modules/.cache");
  if (!existsSync(cache)) return;
  for (const name of readdirSync(cache).filter((entry) => entry.startsWith("gitleaks-"))) {
    cpSync(path.join(cache, name), path.join(child, "node_modules/.cache", name), {
      recursive: true,
    });
  }
}

async function main(): Promise<boolean> {
  const temp = mkdtempSync(path.join(tmpdir(), "groot-child-"));
  const keep = process.argv.includes("--keep");
  const groot = path.join(temp, "groot");
  const release = path.join(temp, "child-at-release");
  const once = path.join(temp, "child-synced-once");
  const child = path.join(temp, "child");
  // The child's engine imports packages, and an install before each sync is slow.
  const modules = path.join(temp, "node_modules");
  try {
    await createChild(release, groot, await createGrootRemote(groot));
    symlinkSync(path.join(root, "node_modules"), modules);
    await syncInFreshClone(release, once);
    await syncInFreshClone(once, child);
    rmSync(modules);
    // The gates diff against origin/main, which is the child's main before the syncs.
    await must(child, "git", "fetch", "--quiet", release, "+main:refs/remotes/origin/main");
    await must(child, "pnpm", "install", "--frozen-lockfile", "--prefer-offline");
    shareGitleaks(child);
    await must(child, "pnpm", "db:generate", "--name", "init");
    // Not a .no-release reason: that would also excuse the packages the sync changed.
    mkdirSync(path.join(child, ".changeset"), { recursive: true });
    writeFileSync(
      path.join(child, ".changeset/init.md"),
      '---\n"child": patch\n---\n\nThe first migration.\n',
    );
    await commitAll(child, "first migration");

    const leg = async (args: string[], name = `pnpm ${args[0]}`, refusal?: string) => {
      const started = performance.now();
      const result = await run(child, "pnpm", args);
      const passed = refusal ? !result.passed && result.output.includes(refusal) : result.passed;
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      if (!passed) console.error(result.output);
      console.log(`${passed ? "✓" : "✗"} child: ${name} (${seconds}s)`);
      return passed;
    };
    const tests = async () => {
      const server = await leg(["test", ...PATIENT]);
      return (await leg(["test:client", ...PATIENT])) && server;
    };
    const passed = await Promise.all([leg(["verify:static"]), tests()]);
    if (passed.includes(false)) return false;

    const feature = path.join(child, FEATURE);
    writeFileSync(feature, CHILD_FILES[FEATURE]!.replace('access: "session"', 'access: "public"'));
    return await leg(
      ["test", TEST],
      "a feature made public by mistake fails its tests",
      "The drawers feature is public, and these routes have no guard: GET /by/:label{[a-z]+}.",
    );
  } finally {
    if (keep) console.log(`child project: ${child}`);
    else rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

if (isChildProject(root)) {
  console.log("child project: this is one, so groot checks the sync there");
} else if (!(await main())) {
  console.error(
    "A child project fails on this tree after `pnpm groot:sync`. A synced file may import or read only synced files, and must not assume the todo demo, groot's name or groot's AGENTS.md. The kit must refuse the child's own mistakes, because groot's app tests do not sync. Rerun with --keep to look inside the child.",
  );
  process.exit(1);
}
