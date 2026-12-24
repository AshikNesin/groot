import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

const SCRIPT = path.resolve("scripts/check-pruned-boot.mjs");
const TIMEOUT = 60_000;

const SERVER = `
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const page = readFileSync("dist/client/index.html", "utf8");
readFileSync("settings.json");
createServer((_, response) => response.end(page)).listen(process.env.PORT);
`;

let dir: string;
let repo: string;

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Dev", "-c", "user.email=dev@example.com", ...args], {
    cwd: repo,
    encoding: "utf8",
  });

function write(file: string, body: string) {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), body);
}

function check(...args: string[]) {
  const scratch = path.join(dir, "tmp");
  mkdirSync(scratch, { recursive: true });
  const run = spawnSync("node", [SCRIPT, ...args], {
    cwd: repo,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: scratch },
  });
  // pnpm keeps its own compile cache there.
  const leftovers = readdirSync(scratch).filter((name) => name !== "node-compile-cache");
  return { status: run.status, stderr: run.stderr, leftovers };
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "pruned-boot-test-"));
  repo = path.join(dir, "repo");
  write("package.json", JSON.stringify({ name: "app", private: true, type: "module" }));
  write("pnpm-lock.yaml", "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n");
  write(".gitignore", "dist/\n.env\n");
  write("dist/client/index.html", '<div id="root"></div>');
  write("dist/server/bundle.js", SERVER);
  git("init", "-q");
  git("add", ".");
  git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "app");
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("check-pruned-boot", () => {
  it(
    "boots files that are not in git yet, and leaves the repo and temp directory as they were",
    () => {
      write("settings.json", "{}");
      const before = [git("status", "--porcelain", "--ignored"), git("ls-files", "--stage")];

      expect(check()).toMatchObject({ status: 0, leftovers: [] });
      expect([git("status", "--porcelain", "--ignored"), git("ls-files", "--stage")]).toEqual(
        before,
      );
    },
    TIMEOUT,
  );

  it(
    "fails on a file the commit would not hold, and prints the server's own error",
    () => {
      write("dist/server/bundle.js", SERVER.replace("settings.json", ".env"));
      write(".env", "");

      const { status, stderr, leftovers } = check();
      expect(status).toBe(1);
      expect(stderr).toContain("server exited before answering /health");
      expect(stderr).toContain("ENOENT: no such file or directory, open '.env'");
      expect(leftovers).toEqual([]);
    },
    TIMEOUT,
  );

  it(
    "gives the server the variables listed as arguments, which a child project's own needs",
    () => {
      write("settings.json", "{}");
      const required =
        'if (process.env.BILLING_URL !== "https://billing.test/?a=b") throw "unset";';
      write("dist/server/bundle.js", `${SERVER}${required}`);

      expect(check().status).toBe(1);
      expect(check("BILLING_URL=https://billing.test/?a=b").status).toBe(0);
    },
    TIMEOUT,
  );
});
