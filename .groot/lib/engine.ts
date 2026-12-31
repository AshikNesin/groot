/**
 * Groot sync engine — full-tree snapshot reconciliation.
 *
 * Instead of diffing upstream commits (fragile: depends on JSON state and on
 * old commits staying reachable), every run reconciles the union of synced
 * files across three trees:
 *
 *   ours   = the child repo working tree
 *   base   = the baseline snapshot from the last sync (refs/groot/baseline,
 *            rebuilt from the boilerplate clone when missing or stale)
 *   theirs = the boilerplate default-branch HEAD
 *
 * This makes sync idempotent and self-healing: a crashed apply, a lost
 * manifest, or a stale report simply reconverges on the next run. Deletions
 * sync safely (only when the local file is unmodified since last sync), and
 * nothing is written until every decision has been computed. The baseline ref
 * and config are advanced last, so a mid-apply crash never loses state.
 *
 * Upstream (child → groot) is the same reconciliation with the sides swapped:
 * groot is the side being written, the child's copy is the incoming change.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "./config";
import { categorizeFile, validateFilePath } from "./patterns";
import {
  git,
  showBlob,
  listTree,
  resolveCommit,
  resolveDefaultBranch,
  resolveLatestVersion,
  fileCommits,
  gitMergeFile,
  readWorkingFile,
  wasEverTracked,
  type TreeEntry,
} from "./git";
import { acquireBoilerplate, releaseBoilerplate } from "./acquire";
import { advanceState, applyChanges } from "./apply";
import { openMergeBase } from "./sync-state";
import { PACKAGE_JSON_FILENAME } from "./package-json-merge";
import { reconcileFile } from "./reconcile";
import { writeSyncReport } from "./report";
import { extractChangelog, findBreakingChanges } from "./changelog";
import { findUnsynced, syncedBlobs } from "./synced-files";
import type { SyncOptions, SyncResult } from "./sync-result";

export type { SyncReport } from "./report";
export type { ConflictItem, SyncOptions, SyncResult } from "./sync-result";
export {
  applyUpstream,
  mergeIntoGroot,
  planUpstream,
  type UpstreamItem,
  type UpstreamOutcome,
  type UpstreamPlan,
} from "./upstream-plan";

/**
 * Report-only context from the upstream commit range: the changelog, breaking
 * changes, drift and skipped files. Best-effort, so it never blocks the sync.
 */
async function describeUpstreamRange(
  result: SyncResult,
  cloneDir: string,
  lastSync: { version?: string | null },
  latestVersion: { version: string } | null | undefined,
  exclusions: string[],
): Promise<void> {
  const lastSyncSha = result.fromCommit;
  const fromRef = lastSync.version ? `v${lastSync.version}` : lastSyncSha;
  const toRef = latestVersion ? `v${latestVersion.version}` : "HEAD";
  result.changelog = await extractChangelog(cloneDir, fromRef, toRef);
  result.breakingChanges = findBreakingChanges(result.changelog);

  try {
    const changed = (
      await git(cloneDir, "diff", "--name-only", "--diff-filter=d", `${lastSyncSha}..HEAD`)
    )
      .split("\n")
      .filter(Boolean);
    for (const file of changed) {
      if (!validateFilePath(file).valid) continue;
      const { action } = categorizeFile(file, exclusions);
      if (action === "drift") result.drift.push(file);
      else if (action === "skip-immutable") result.skipped.immutable.push(file);
      else if (action === "skip-app") result.skipped.appSpecific.push(file);
    }
  } catch {
    /* report-only — never block the sync */
  }
}

/** What one run reads to decide a file: the three trees and what was found about them. */
interface ReconcileContext {
  projectRoot: string;
  cloneDir: string;
  targetCommit: string;
  theirsEntries: Map<string, TreeEntry>;
  baseEntries: Map<string, TreeEntry>;
  base: Awaited<ReturnType<typeof openMergeBase>>;
  outdated: string[];
  result: SyncResult;
}

/**
 * Decides one candidate file and records the decision in `result`. Each file
 * is independent (a unique path, a stateless git merge in its own temp
 * folder), so the caller runs every file at once.
 */
async function reconcileCandidate(ctx: ReconcileContext, path: string): Promise<void> {
  const { projectRoot, cloneDir, targetCommit, theirsEntries, baseEntries, base, outdated } = ctx;
  const { result } = ctx;
  const lastSyncSha = base.commit;
  const lastSyncReachable = base.reachable;
  const theirsEntry = theirsEntries.get(path) ?? null;
  const baseEntry = baseEntries.get(path) ?? null;
  const localPath = join(projectRoot, path);

  // Fast path: unchanged upstream since last sync (base blob == theirs
  // blob). When the file is present locally, every branch of the decision
  // table is a no-op, so skip the reads/merge entirely. When it's MISSING
  // locally we fall through to the reconcile path instead of classifying
  // here, so the deletion checks (kept-local-deletion and the
  // first-adoption guard) live in one place instead of being duplicated.
  // package.json is always merged: older engines appended new
  // dependencies unsorted, and a merge puts them in order.
  const unchangedUpstream = theirsEntry && baseEntry && theirsEntry.sha === baseEntry.sha;
  const isOutdated = outdated.includes(path);
  if (unchangedUpstream && !isOutdated && path !== PACKAGE_JSON_FILENAME) {
    const exists = await readFile(localPath)
      .then(() => true)
      .catch(() => false);
    if (exists) return;
  }

  const ours = await readWorkingFile(projectRoot, path);
  const baseContent = isOutdated ? ours : baseEntry ? await base.read(path) : null;
  const theirs = theirsEntry ? await showBlob(cloneDir, targetCommit, path) : null;

  const outcome = await reconcileFile({ path, ours, base: baseContent, theirs }, gitMergeFile);
  const executable = theirsEntry?.mode === "100755";

  switch (outcome.kind) {
    case "identical":
    case "ignore":
      break;
    case "auto-apply": {
      // First-adoption guard. Reconcile calls a file "new upstream" when
      // it has no base entry, but a missing base means "not synced at the
      // last sync", not "never existed here": the baseline is a snapshot
      // of groot's tree filtered by whichever classifier ran last, so a
      // path the kit only just grew to own has no base while the child
      // may have tracked it all along. When this repo's own history shows
      // the path was tracked and it is gone now, that is a deliberate
      // local deletion, not an adoption — honor it instead of
      // resurrecting a file the child chose to drop. Tracked-and-present
      // files never reach this branch (reconcile already returned
      // identical or merged above); this catches ours-missing only.
      const resurrectingDeletion =
        ours === null && baseEntry === null && (await wasEverTracked(projectRoot, path));
      if (resurrectingDeletion) {
        result.keptLocalDeletions.push(path);
      } else {
        result.autoApply.push({ file: path, content: outcome.content, executable });
      }
      break;
    }
    case "auto-merged":
      result.autoMerged.push({ file: path, content: outcome.content, executable });
      break;
    case "conflict":
      result.conflicts.push({
        file: path,
        content: outcome.content,
        hasBase: baseContent !== null,
        conflicts: outcome.conflicts,
        commits: lastSyncReachable ? await fileCommits(cloneDir, lastSyncSha, path) : [],
      });
      break;
    case "binary-conflict":
      result.binaryConflicts.push(path);
      break;
    case "delete":
      result.deleted.push(path);
      break;
    case "review-delete":
      result.reviewDeletions.push(path);
      break;
    case "kept-local-deletion": {
      // The baseline (a snapshot of groot's tree) says this file was synced
      // but it's gone locally. That's usually an intentional delete, but
      // the baseline is built from groot's tree, not this repo's history —
      // a file a prior sync wrote into the working tree but never committed
      // (then swept, e.g. by `git clean -fd`) is indistinguishable from a
      // deliberate delete without consulting this repo's own history. Honor
      // the deletion only when the file was ever tracked here; otherwise
      // it's a phantom that never landed, so restore theirs.
      if (await wasEverTracked(projectRoot, path)) {
        result.keptLocalDeletions.push(path);
      } else {
        result.autoApply.push({ file: path, content: outcome.theirs, executable });
      }
      break;
    }
  }
}

export async function runSync(projectRoot: string, opts: SyncOptions): Promise<SyncResult> {
  const config = await loadConfig(projectRoot);
  const exclusions = config.additional_exclusions;

  const defaultBranch = await resolveDefaultBranch(config.boilerplate.repo);
  const repo = await acquireBoilerplate({
    repoUrl: config.boilerplate.repo,
    name: config.boilerplate.name,
    defaultBranch,
    purpose: "sync",
    ensureCommitReachable: config.last_sync.commit,
    fetchTags: true,
  });

  try {
    const cloneDir = repo.dir;
    // Independent reads on the clone — run concurrently.
    const [targetCommit, latestVersion, base] = await Promise.all([
      resolveCommit(cloneDir, "HEAD"),
      resolveLatestVersion(cloneDir),
      openMergeBase(projectRoot, cloneDir, config.last_sync),
    ]);
    const lastSyncSha = base.commit;
    const lastSyncReachable = base.reachable;
    console.log(`Base: ${base.description}`);

    // --- Candidate set: union of synced files in boilerplate HEAD and in the
    // baseline (the latter catches upstream deletions).
    const theirsEntries = syncedBlobs(await listTree(cloneDir, targetCommit), exclusions);
    const baseEntries = syncedBlobs(await base.entries(), exclusions);

    const { outdated, unconfirmed } = await findUnsynced(
      projectRoot,
      repo,
      theirsEntries,
      baseEntries,
      base.exact,
    );

    const candidates = [...new Set([...theirsEntries.keys(), ...baseEntries.keys()])].sort();

    const result: SyncResult = {
      fromCommit: lastSyncSha,
      toCommit: targetCommit,
      fromVersion: config.last_sync.version ?? null,
      toVersion: latestVersion?.version ?? null,
      changelog: [],
      breakingChanges: [],
      autoApply: [],
      autoMerged: [],
      conflicts: [],
      binaryConflicts: [],
      deleted: [],
      reviewDeletions: [],
      keptLocalDeletions: [],
      outdated,
      unconfirmed,
      drift: [],
      skipped: { immutable: [], appSpecific: [] },
    };

    if (lastSyncReachable) {
      await describeUpstreamRange(result, cloneDir, config.last_sync, latestVersion, exclusions);
    }

    const ctx: ReconcileContext = {
      projectRoot,
      cloneDir,
      targetCommit,
      theirsEntries,
      baseEntries,
      base,
      outdated,
      result,
    };
    await Promise.all(candidates.map((path) => reconcileCandidate(ctx, path)));

    // --- Apply phase. Everything is computed; now write, then advance state
    // last so a crash mid-apply never moves the baseline.
    if (opts.mode === "apply") {
      await applyChanges(projectRoot, result, opts);
      await advanceState(projectRoot, cloneDir, config, {
        targetCommit,
        version: latestVersion?.version ?? null,
        theirsEntries: [...theirsEntries.values()],
      });
    }

    await writeSyncReport(projectRoot, result);

    return result;
  } finally {
    await releaseBoilerplate(repo);
  }
}
