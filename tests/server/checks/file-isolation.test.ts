/**
 * The `server` project shares modules between files (`isolate: false`), so the
 * setup must fail a file that leaves state behind. This runs the probes in
 * `tests/server/checks/isolation-probes` through the real setup and verifies
 * which files failed and why.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, stat } from "node:fs";
import { tmpdir } from "node:os";
import path, { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { setByTestRunner, settle, trackOpenedResources } from "../fixtures/file-isolation";

type Report = {
  testResults: { name: string; status: string; message: string }[];
};

function runProbes(): Map<string, { status: string; message: string }> {
  const dir = mkdtempSync(join(tmpdir(), "isolation-probes-"));
  try {
    const out = join(dir, "report.json");
    spawnSync(
      "pnpm",
      [
        "exec",
        "vp",
        "test",
        "run",
        "--config",
        "vitest.config.server.ts",
        "--project",
        "server:isolation-probes",
        "--max-workers",
        "1",
        "--reporter",
        "json",
        "--outputFile",
        out,
      ],
      {
        encoding: "utf8",
        timeout: 60_000,
        env: { ...process.env, ISOLATION_PROBES: "1", NODE_ENV: "test" },
      },
    );
    const report = JSON.parse(readFileSync(out, "utf8")) as Report;
    return new Map(
      report.testResults.map((r) => [
        r.name.split("/").at(-1)!,
        { status: r.status, message: r.message },
      ]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("isolation between server test files", () => {
  const results = runProbes();

  it("passes a file that stubs through vitest and closes what it opens", () => {
    expect(results.get("clean.probe.ts")).toMatchObject({ status: "passed" });
  });

  it.each([
    ["env.probe.ts", "process.env.ISOLATION_PROBE_LEAK changed: set it with vi.stubEnv"],
    ["global.probe.ts", "globalThis.isolationProbeLeak added: set it with vi.stubGlobal"],
    ["server.probe.ts", "1 TCP server still listening"],
    ["socket.probe.ts", "TCP socket still open"],
    ["child.probe.ts", "1 child process still running"],
    ["timer.probe.ts", "1 timer (setTimeout/setInterval) still due"],
  ])("fails %s, naming what it left: %s", (file, leak) => {
    const result = results.get(file);
    expect(result?.status).toBe("failed");
    expect(result?.message).toContain(
      "This file left state behind for the next file in its worker",
    );
    expect(result?.message).toContain(leak);
  });
});

function stallThenSettle(open: Parameters<typeof settle>[0]): Promise<string[]> {
  return new Promise((resolve, reject) => {
    stat(".", () => {
      const end = performance.now() + 20;
      while (performance.now() < end);
      settle(open, 0).then(resolve, reject);
    });
  });
}

describe("the end-of-file timer check", () => {
  it("lets a timer that came due while the worker stalled run before it judges the file", async () => {
    const opened = trackOpenedResources();
    try {
      setTimeout(() => {}, 1);
      expect(await stallThenSettle(opened.open)).toEqual([]);
    } finally {
      opened.stop();
    }
  });

  it("still names a timer due after the deadline", async () => {
    const opened = trackOpenedResources();
    const timer = setTimeout(() => {}, 60_000);
    try {
      expect(await stallThenSettle(opened.open)).toEqual([
        "1 timer (setTimeout/setInterval) still due: close or clear it",
        expect.stringMatching(
          /^ {2}a timer set at .*tests\/server\/checks\/file-isolation\.test\.ts:\d+:\d+/,
        ),
      ]);
    } finally {
      clearTimeout(timer);
      opened.stop();
    }
  });

  it("does not count the test runner's own timer, which reports progress every 100 ms", () => {
    const fixture = path.join(import.meta.dirname, "../fixtures/file-isolation.ts");
    const hook = [
      "Error: set",
      `    at AsyncHook.init (${fixture}:39:91)`,
      "    at emitInitNative (node:internal/async_hooks:206:43)",
      "    at new Timeout (node:internal/timers:200:5)",
      "    at setTimeout (node:timers:135:19)",
    ];
    const runner =
      "    at call (file:///repo/node_modules/.pnpm/vitest@5.1.0/node_modules/vitest/dist/chunks/run.CjdgFZiW.js:3817:19)";
    const test = "    at /repo/tests/server/checks/some.test.ts:12:5";

    expect(setByTestRunner([...hook, runner].join("\n"))).toBe(true);
    expect(setByTestRunner([...hook, test, runner].join("\n"))).toBe(false);
  });
});
