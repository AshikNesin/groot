// The commit a gate checks. CI sees only what is committed, so a gate that
// reads HEAD passes here on a new file it has not seen and fails there.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

const AUTHOR = { name: "Working tree", email: "working-tree@localhost" };

/**
 * The commit `git add -A && git commit` would make now, without moving a
 * branch or touching the index. HEAD itself when nothing is uncommitted, so a
 * CI checkout is judged by the commit it checked out.
 */
export function workingTreeCommit(cwd = process.cwd()) {
  const scratch = mkdtempSync(path.join(tmpdir(), "working-tree-"));
  const env = {
    ...process.env,
    GIT_INDEX_FILE: path.join(scratch, "index"),
    GIT_AUTHOR_NAME: AUTHOR.name,
    GIT_AUTHOR_EMAIL: AUTHOR.email,
    GIT_COMMITTER_NAME: AUTHOR.name,
    GIT_COMMITTER_EMAIL: AUTHOR.email,
  };
  const git = (args, options) =>
    execFileSync("git", args, { cwd, encoding: "utf8", ...options }).trim();
  try {
    // A copy of the index keeps its stat cache, so git hashes only changed files.
    const index = path.resolve(cwd, git(["rev-parse", "--git-path", "index"]));
    if (existsSync(index)) copyFileSync(index, env.GIT_INDEX_FILE);
    git(["add", "--all"], { env });
    const tree = git(["write-tree"], { env });
    if (tree === git(["rev-parse", "HEAD^{tree}"])) return git(["rev-parse", "HEAD"]);
    return git(["commit-tree", tree, "-p", "HEAD", "-m", "Working tree"], { env });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
