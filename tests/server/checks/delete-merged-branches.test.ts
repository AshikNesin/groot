import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

const SCRIPT = "scripts/delete-merged-branches.sh";
const ID = ["-c", "user.email=t@example.com", "-c", "user.name=t"];

let dir: string;
let work: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "pipe"] })
    .toString()
    .trim();

/** Create a branch off main with one commit of its own and push it. */
function branch(name: string) {
  // Make the commit on a fixed local name, then push that commit as `name`.
  // `git branch` refuses to create a name such as `-lead`, and checking it out
  // would fail too (git reads a leading dash as an option), but the ref is
  // valid and a push creates it: which is how it can exist on a remote.
  git(work, "checkout", "-q", "-B", "scratch", "main");
  git(work, ...ID, "commit", "-q", "--allow-empty", "-m", `work on ${name}`);
  git(work, "checkout", "-q", "main");
  git(work, "push", "-q", "origin", `scratch:refs/heads/${name}`);
}

/** Merge `name` into main with a merge commit, so the branch keeps its own tip. */
function mergeIntoMain(name: string) {
  git(work, "fetch", "-q", "origin");
  git(work, "checkout", "-q", "main");
  // Merge the remote ref: it is what the script reads, and `origin/-lead`
  // cannot be mistaken for an option the way `-lead` would be.
  git(work, ...ID, "merge", "-q", "--no-ff", "-m", `Merge ${name}`, `origin/${name}`);
  git(work, "push", "-q", "origin", "main");
}

/** Run the script in `cwd`; returns its output lines and whether it exited 0. */
function runIn(cwd: string, ...protectedNames: string[]) {
  const options = {
    cwd,
    encoding: "utf8" as const,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  };
  try {
    const out = execFileSync("bash", [path.resolve(SCRIPT), ...protectedNames], options);
    return { lines: out.trim().split("\n").filter(Boolean), ok: true };
  } catch (error) {
    const failed = error as { stdout?: string };
    return { lines: (failed.stdout ?? "").trim().split("\n").filter(Boolean), ok: false };
  }
}

/** Run the script in the test repository. */
const run = (...protectedNames: string[]) => runIn(work, ...protectedNames);

/** Remote branches other than main, without the `origin/` prefix. */
const remoteBranches = () =>
  git(work, "branch", "-r", "--format", "%(refname)")
    .split("\n")
    // Full names, so `refs/remotes/origin/HEAD` (short: the bare `origin`) is not a branch.
    .map((ref) => ref.replace(/^refs\/remotes\/origin\//, ""))
    .filter((name) => name !== "HEAD" && name !== "main")
    .sort();

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "groot-branches-"));
  const origin = path.join(dir, "origin.git");
  work = path.join(dir, "work");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]);
  execFileSync("git", ["clone", "-q", origin, work], { stdio: "ignore" });
  git(work, ...ID, "commit", "-q", "--allow-empty", "-m", "c1");
  git(work, "push", "-q", "origin", "main");
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("delete-merged-branches.sh", () => {
  it("deletes a merged branch and keeps an unmerged one", () => {
    branch("merged");
    branch("in-progress");
    mergeIntoMain("merged");

    const result = run();

    expect(result).toEqual({ lines: ["kept main default", "deleted merged"], ok: true });
    expect(remoteBranches()).toEqual(["in-progress"]);
  });

  it("deletes a branch whose name starts with a dash, which git would otherwise read as an option", () => {
    // `git push origin --delete "-lead"` without `--` prints git's usage and
    // exits 129: the name is taken for a flag.
    branch("-lead");
    mergeIntoMain("-lead");

    // `-lead` sorts before `main`, so its line comes first; order is not the point.
    expect(run()).toEqual({
      lines: expect.arrayContaining(["kept main default", "deleted -lead"]),
      ok: true,
    });
    expect(remoteBranches()).toEqual([]);
  });

  it("reads one branch per line, so names need no word splitting or globbing", () => {
    // Git forbids spaces and the glob characters in branch names, so the
    // unquoted `$(...)` the workflow used could not split a name. These cover
    // the characters it does allow, including non-ASCII and a leading digit.
    const names = [
      "release/1.0",
      "feature/emoji-🚀",
      "ünïcödé",
      "a.b.c",
      "2fa",
      "dependabot/npm_and_yarn/x-1.2.3",
    ];
    for (const name of names) branch(name);
    for (const name of names) mergeIntoMain(name);

    // Every one is deleted; the order is git's ref order, which is not the point.
    const result = run();
    expect(result.ok).toBe(true);
    expect(result.lines.filter((line) => line !== "kept main default").sort()).toEqual(
      names.map((name) => `deleted ${name}`).sort(),
    );
    expect(remoteBranches()).toEqual([]);
  });

  it("keeps the default branch, the built-in protected names and extra ones given as arguments", () => {
    // `main` is merged into itself and so is listed; the rest are merged for real.
    for (const name of ["master", "develop", "staging", "release-1.0", "plain"]) branch(name);
    for (const name of ["master", "develop", "staging", "release-1.0", "plain"])
      mergeIntoMain(name);

    const result = run("release-1.0");

    // Which branch had which outcome matters; the order is git's ref order.
    const outcomes = Object.fromEntries(
      result.lines.map((line) => {
        const [verb, name] = line.split(" ");
        return [name, verb];
      }),
    );
    expect(outcomes).toEqual({
      main: "kept",
      master: "kept",
      develop: "kept",
      staging: "kept",
      "release-1.0": "kept",
      plain: "deleted",
    });
    // Each kept branch says why.
    expect(result.lines).toEqual(
      expect.arrayContaining([
        "kept main default",
        "kept master protected",
        "kept develop protected",
        "kept staging protected",
        "kept release-1.0 protected",
      ]),
    );
    expect(result.ok).toBe(true);
    expect(remoteBranches()).toEqual(["develop", "master", "release-1.0", "staging"]);
  });

  it("keeps a branch whose tip is the default branch's tip", () => {
    // Pushed straight from main: no commits of its own.
    git(work, "push", "-q", "origin", "main:refs/heads/just-created");

    expect(run()).toEqual({
      lines: expect.arrayContaining(["kept main default", "kept just-created at-default-tip"]),
      ok: true,
    });
    expect(remoteBranches()).toEqual(["just-created"]);
  });

  it("exits non-zero when the default branch cannot be determined, touching nothing", () => {
    // An empty remote: `git remote show` answers "HEAD branch: (unknown)".
    const empty = path.join(dir, "empty.git");
    execFileSync("git", ["init", "-q", "--bare", empty]);
    execFileSync("git", ["clone", "-q", empty, path.join(dir, "empty-work")], { stdio: "ignore" });
    const result = runIn(path.join(dir, "empty-work"));

    expect(result).toEqual({ lines: [], ok: false });
    expect(git(path.join(dir, "empty-work"), "ls-remote", "--heads", "origin")).toBe("");
  });
});
