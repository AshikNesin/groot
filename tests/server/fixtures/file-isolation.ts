import { createHook } from "node:async_hooks";
import { afterAll, vi } from "vite-plus/test";
import { setErrorReporter } from "@groot/core/errors";
import {
  configureLogger,
  getLoggerSettings,
  setScrubber,
  type LoggerSettings,
} from "@groot/core/logger";
import { flushJobLogs, jobRunner } from "@groot/jobs/server";

const TRACKED = new Set([
  "Timeout",
  "TCPSERVERWRAP",
  "TCPWRAP",
  "PIPESERVERWRAP",
  "PIPEWRAP",
  "PROCESSWRAP",
  "UDPWRAP",
  "FSEVENTWRAP",
  "STATWATCHER",
  "SIGNALWRAP",
  "TTYWRAP",
]);

const READABLE: Record<string, string> = {
  Timeout: "timer (setTimeout/setInterval) still due",
  TCPSERVERWRAP: "TCP server still listening",
  TCPWRAP: "TCP socket still open",
  PIPESERVERWRAP: "pipe server still listening",
  PIPEWRAP: "pipe still open",
  PROCESSWRAP: "child process still running",
  UDPWRAP: "UDP socket still open",
  FSEVENTWRAP: "file watcher still watching",
  STATWATCHER: "fs.watchFile watcher still watching",
  SIGNALWRAP: "signal listener still installed",
  TTYWRAP: "TTY still open",
};

const CALLERS_NAMED = 3;

type Opened = Map<number, { type: string; resource: WeakRef<object>; setAt: string | null }>;

function setters(stack: string): string[] {
  return stack
    .split("\n")
    .slice(1)
    .filter(
      (frame) =>
        !frame.includes("(node:") &&
        !frame.includes("<anonymous>") &&
        !frame.includes(import.meta.filename),
    );
}

export function setByTestRunner(stack: string): boolean {
  return setters(stack)[0]?.includes("/node_modules/vitest/") ?? false;
}

export function trackOpenedResources(): { open: Opened; stop(): void } {
  const open: Opened = new Map();
  const hook = createHook({
    init(id, type, _trigger, resource) {
      if (!TRACKED.has(type)) return;
      const stack = type === "Timeout" ? (new Error("set").stack ?? "") : null;
      if (stack !== null && setByTestRunner(stack)) return;
      const setAt =
        stack === null
          ? null
          : setters(stack)
              .slice(0, CALLERS_NAMED)
              .map((frame) => frame.trim())
              .join(", called ") || null;
      open.set(id, { type, resource: new WeakRef(resource), setAt });
    },
    destroy(id) {
      open.delete(id);
    },
  }).enable();
  return { open, stop: () => hook.disable() };
}

function holdsOpen({ type, resource }: { type: string; resource: WeakRef<object> }): boolean {
  if (type !== "Timeout") return true;
  const timer = resource.deref() as { hasRef?: () => boolean } | undefined;
  return timer?.hasRef?.() ?? false;
}

function stillOpen(open: Opened): string[] {
  const counts = new Map<string, number>();
  const setAt = new Set<string>();
  for (const entry of open.values()) {
    if (!holdsOpen(entry)) continue;
    counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
    if (entry.setAt !== null) setAt.add(entry.setAt);
  }
  return [
    ...[...counts].map(([type, n]) => `${n} ${READABLE[type] ?? type}: close or clear it`),
    ...[...setAt].map((frame) => `  a timer set ${frame}`),
  ];
}

// Well-known one-time globals installed by runtime/SDK modules on first lazy import.
const INSTALLED_ON_IMPORT =
  /^(Symbol\()?(__[a-zA-Z]+|_sentryDebugIds|openai\.node\.[a-zA-Z0-9.]+|opentelemetry\.js\.api\.\d+|undici\.globalDispatcher\.\d+|graceful-fs\.queue|signal-exit emitter|vite-plus:raw-config-scope)\)?$/;

type Snapshot = {
  env: Record<string, string | undefined>;
  globals: Set<PropertyKey>;
};

function changedProcessState(before: Snapshot): string[] {
  const leaks: string[] = [];
  for (const key of new Set([...Object.keys(before.env), ...Object.keys(process.env)])) {
    if (before.env[key] !== process.env[key]) {
      leaks.push(`process.env.${key} changed: set it with vi.stubEnv, which the setup undoes`);
    }
  }
  for (const key of Reflect.ownKeys(globalThis)) {
    if (!before.globals.has(key) && !INSTALLED_ON_IMPORT.test(String(key))) {
      leaks.push(
        `globalThis.${String(key)} added: set it with vi.stubGlobal, which the setup undoes`,
      );
    }
  }
  return leaks;
}

export async function settle(open: Opened, ms = 250): Promise<string[]> {
  const until = vi.getRealSystemTime() + ms;
  for (;;) {
    const lastLook = vi.getRealSystemTime() >= until;
    await new Promise((resolve) => setTimeout(resolve, 0).unref());
    await new Promise((resolve) => setImmediate(resolve));
    const left = stillOpen(open);
    if (left.length === 0 || lastLook) return left;
    await new Promise((resolve) => setTimeout(resolve, 10).unref());
  }
}

const initialLoggerWrite: LoggerSettings["write"] = getLoggerSettings().write;

async function resetAppState(): Promise<void> {
  await jobRunner.stop();
  await flushJobLogs();
  jobRunner.reset();
  setErrorReporter(() => undefined);
  setScrubber(undefined);
  configureLogger({ write: initialLoggerWrite });
}

export function guardFileIsolation(closeDatabase: () => void): void {
  // Touch stdio lazily before the hook starts, so first-write TTY/pipe creation
  // inside a test is not blamed on that file.
  if (!process.stdin || !process.stdout || !process.stderr) {
    throw new Error("stdio streams are missing");
  }
  const before: Snapshot = {
    env: { ...process.env },
    globals: new Set(Reflect.ownKeys(globalThis)),
  };
  const opened = trackOpenedResources();
  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    const leaks = changedProcessState(before);

    await resetAppState();
    closeDatabase();
    leaks.push(...(await settle(opened.open)));
    opened.stop();

    if (leaks.length > 0) {
      throw new Error(
        `This file left state behind for the next file in its worker:\n  ${leaks.join("\n  ")}\n` +
          "Set env with vi.stubEnv and globals with vi.stubGlobal, close and await every server, socket and child the file opens, and clear a timer you race against in a finally. A file whose source matches MODULE_MOCK in tests/server/fixtures/isolated-suites.ts (vi.mock and its kin) runs in the server:isolated project.",
      );
    }
  }, 0);
}
