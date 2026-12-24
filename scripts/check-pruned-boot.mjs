#!/usr/bin/env node
/**
 * Boots the production artifact the way a deploy does: the files a commit made
 * now would hold, plus dist/, with production dependencies only. Catches an
 * import that resolves in the full workspace and not in production, which the
 * build and the tests both pass. Run `pnpm build` first.
 *
 * Everything runs in a temporary directory on a free port, so a server you
 * already run and your data directory are left alone.
 *
 * Usage: node scripts/check-pruned-boot.mjs [KEY=value ...]
 * Each KEY=value is a variable the server also gets. A child project whose
 * server refuses to start without more of them lists them in its own
 * `check:boot` package script, which a sync keeps.
 */

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { cpSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { workingTreeCommit } from "./lib/working-tree.mjs";

const HEALTH_TIMEOUT_MS = 60_000;
const STOP_TIMEOUT_MS = 15_000;
const BUNDLE = "dist/server/bundle.js";
const CLIENT = "dist/client/index.html";

const dir = mkdtempSync(path.join(tmpdir(), "pruned-boot-"));
const logFile = path.join(dir, "boot.log");
let running;

// Each child leads its own process group, so stopping it also stops what it
// started: a pnpm worker left behind would write to a directory already removed.
function start(command, args, options) {
  running = spawn(command, args, { detached: true, ...options });
  return running;
}

const isRunning = (child) => child.exitCode === null && child.signalCode === null;

// One cleanup for a pass, a failure and Ctrl+C.
process.on("exit", () => {
  if (running?.pid && isRunning(running)) process.kill(-running.pid, "SIGKILL");
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(1));

function fail(message) {
  console.error(message);
  if (existsSync(logFile)) console.error(readFileSync(logFile, "utf8"));
  process.exit(1);
}

async function run(command, args, options) {
  const [code] = await once(start(command, args, { stdio: "inherit", ...options }), "exit");
  if (code !== 0) fail(`\`${command} ${args.join(" ")}\` failed`);
}

async function freePort() {
  const probe = createServer().listen(0);
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  return port;
}

async function answers(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

for (const file of [BUNDLE, CLIENT]) {
  if (!existsSync(file)) fail(`${file} is missing. Run \`pnpm build\` first.`);
}

const archive = path.join(dir, "commit.tar");
await run("git", ["archive", "--output", archive, workingTreeCommit()]);
await run("tar", ["-xf", archive, "-C", dir]);
cpSync("dist", path.join(dir, "dist"), { recursive: true });

const production = { cwd: dir, env: { ...process.env, NODE_ENV: "production" } };
await run("pnpm", ["install", "--frozen-lockfile", "--prod", "--ignore-scripts"], production);
await run("pnpm", ["rebuild"], production);

const port = await freePort();
const origin = `http://localhost:${port}`;
const log = openSync(logFile, "w");
const extraEnv = Object.fromEntries(process.argv.slice(2).map((arg) => arg.split(/=(.*)/s, 2)));
// Only these variables: a key from your shell would reach a real service, such
// as the startup notification, and a setting from it would hide a missing one.
const server = start(process.execPath, [BUNDLE], {
  cwd: dir,
  env: {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    JWT_SECRET_KEY: randomBytes(32).toString("hex"),
    ADMIN_AUTH_KEY: randomBytes(32).toString("hex"),
    RP_ID: "localhost",
    ORIGIN: origin,
    PORT: String(port),
    DATABASE_URL: "file:./tmp/boot.db",
    ...extraEnv,
  },
  stdio: ["ignore", log, log],
});
const exited = once(server, "exit");

const started = performance.now();
while ((await answers(`${origin}/health`)) === null) {
  if (!isRunning(server)) fail("server exited before answering /health");
  if (performance.now() - started > HEALTH_TIMEOUT_MS) {
    fail(`server did not answer /health within ${HEALTH_TIMEOUT_MS / 1000}s`);
  }
  await sleep(100);
}
if ((await answers(`${origin}/`)) !== readFileSync(CLIENT, "utf8")) {
  fail(`server did not answer / with ${CLIENT}`);
}

server.kill("SIGTERM");
const stopped = await Promise.race([exited, sleep(STOP_TIMEOUT_MS, null, { ref: false })]);
if (!stopped) fail(`server still up ${STOP_TIMEOUT_MS / 1000}s after SIGTERM`);
console.log("pruned boot: /health answered, the client was served and SIGTERM stopped the server");
