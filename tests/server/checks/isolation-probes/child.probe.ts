import { spawn } from "node:child_process";
import { expect, it } from "vite-plus/test";

it("leaves a child process running", () => {
  // Stays alive until the worker closes its stdin pipe on exit, so no orphan
  // process outlives the probe runner.
  const child = spawn(
    process.execPath,
    ["-e", "process.stdin.resume(); process.stdin.on('end', () => process.exit(0));"],
    { stdio: ["pipe", "ignore", "ignore"] },
  );
  expect(child.pid).toBeGreaterThan(0);
});
