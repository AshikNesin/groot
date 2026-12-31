import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fetchFullHistory, type AcquiredRepo } from "./acquire";
import { loadConfig } from "./config";
import {
  blobSha,
  fileVersions,
  gitMergeFile,
  readWorkingFile,
  resolveCommit,
  showBlob,
} from "./git";
import { reconcileFile } from "./reconcile";
import { openMergeBase } from "./sync-state";
import { syncedBlobs } from "./synced-files";

/**
 * Upstream (child → groot): the sync's reconciliation with the sides swapped.
 * Groot is the side being written, the child's copy is the incoming change.
 */

/**
 * What a child's change does to groot. Groot is the side being written
 * (ours = groot HEAD), the child's copy is the incoming change (theirs), and
 * the last sync is the base — so groot's changes since then are kept and
 * overlapping edits surface as conflicts instead of being reverted.
 */
export type UpstreamOutcome =
  | { kind: "ready"; content: Buffer | string }
  | { kind: "up-to-date" }
  | { kind: "conflict"; conflicts: number }
  | { kind: "binary-conflict" }
  | { kind: "deleted-in-groot" };

export interface UpstreamItem {
  file: string;
  /** Groot at the last sync. */
  base: Buffer;
  /** The child's working-tree copy. */
  local: Buffer;
  /** Groot HEAD the plan was computed against, or null when groot deleted the file. */
  groot: Buffer | null;
  outcome: UpstreamOutcome;
}

export interface UpstreamPlan {
  baseCommit: string;
  /** False when a file below may never have synced (see findUnsynced). */
  baseIsExact: boolean;
  grootCommit: string;
  /** Synced files the child changed since the last sync that groot does not already have. */
  items: UpstreamItem[];
}

export async function mergeIntoGroot(
  file: string,
  base: Buffer,
  local: Buffer,
  groot: Buffer | null,
): Promise<UpstreamOutcome> {
  const outcome = await reconcileFile(
    { path: file, ours: groot, base, theirs: local },
    gitMergeFile,
  );
  switch (outcome.kind) {
    case "identical":
      return { kind: "up-to-date" };
    case "auto-apply":
    case "auto-merged":
      return { kind: "ready", content: outcome.content };
    case "conflict":
      return { kind: "conflict", conflicts: outcome.conflicts };
    case "binary-conflict":
      return { kind: "binary-conflict" };
    case "kept-local-deletion":
      return { kind: "deleted-in-groot" };
    default:
      // The remaining outcomes need a missing base or child copy, which
      // upstream never passes.
      throw new Error(`Unexpected ${outcome.kind} reconciling ${file} for upstream`);
  }
}

/** Every synced file the child changed since the last sync, merged onto groot HEAD. */
export async function planUpstream(projectRoot: string, repo: AcquiredRepo): Promise<UpstreamPlan> {
  const config = await loadConfig(projectRoot);
  const [grootCommit, base] = await Promise.all([
    resolveCommit(repo.dir, "HEAD"),
    openMergeBase(projectRoot, repo.dir, config.last_sync),
  ]);
  console.log(`Base: ${base.description}`);

  const changed: { file: string; local: Buffer }[] = [];
  await Promise.all(
    [...syncedBlobs(await base.entries(), config.additional_exclusions).values()].map(
      async ({ path, sha }) => {
        // Local deletions are not upstreamed.
        const local = await readWorkingFile(projectRoot, path);
        if (local !== null && blobSha(local) !== sha) changed.push({ file: path, local });
      },
    ),
  );

  const items: UpstreamItem[] = [];
  if (changed.length > 0) await fetchFullHistory(repo);
  await Promise.all(
    changed.map(async ({ file, local }) => {
      // An old groot copy, kept or never synced, would undo what groot did since.
      if ((await fileVersions(repo.dir, file)).includes(blobSha(local))) return;
      const baseContent = await base.read(file);
      if (baseContent === null) return;

      const groot = await showBlob(repo.dir, grootCommit, file);
      const outcome = await mergeIntoGroot(file, baseContent, local, groot);
      if (outcome.kind === "up-to-date") return;
      items.push({ file, base: baseContent, local, groot, outcome });
    }),
  );
  items.sort((a, b) => a.file.localeCompare(b.file));

  return { baseCommit: base.commit, baseIsExact: base.exact, grootCommit, items };
}

/**
 * Write `items` into the groot working tree at `grootDir`, re-merging each
 * against that tree's copy so the result is exact even when it is not the
 * commit the plan was computed against. Nothing is written when any item no
 * longer merges cleanly; those files are returned in `unmerged`.
 */
export async function applyUpstream(
  grootDir: string,
  items: UpstreamItem[],
): Promise<{ written: string[]; unmerged: string[] }> {
  const writes: { file: string; content: Buffer | string }[] = [];
  const unmerged: string[] = [];
  for (const item of items) {
    const groot = await readFile(join(grootDir, item.file)).catch(() => null);
    const outcome = await mergeIntoGroot(item.file, item.base, item.local, groot);
    if (outcome.kind === "ready") writes.push({ file: item.file, content: outcome.content });
    else if (outcome.kind !== "up-to-date") unmerged.push(item.file);
  }
  if (unmerged.length > 0) return { written: [], unmerged };

  for (const { file, content } of writes) {
    await writeFile(join(grootDir, file), content);
  }
  return { written: writes.map((w) => w.file), unmerged };
}
