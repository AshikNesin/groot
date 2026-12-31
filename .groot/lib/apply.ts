import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { BASELINE_REF, readBaselineInfo, writeBaseline } from "./baseline";
import { saveConfig, type SyncConfig } from "./config";
import { dirtyPaths, shaMatches, type TreeEntry } from "./git";
import { syncRules } from "./patterns";
import type { SyncOptions, SyncResult, WriteItem } from "./sync-result";
import { writeManifest } from "./sync-state";

/**
 * The write half of a sync. Every decision is already in the `SyncResult`, so
 * `applyChanges` only writes, and `advanceState` moves the baseline and the
 * config last: a crash in between leaves the next run to converge again.
 */

export async function applyChanges(
  projectRoot: string,
  result: SyncResult,
  opts: SyncOptions,
): Promise<void> {
  const writes: WriteItem[] = [...result.autoApply, ...result.autoMerged];
  const touched = [
    ...writes.map((w) => w.file),
    ...result.deleted,
    ...(opts.skipConflicts ? [] : result.conflicts.map((c) => c.file)),
  ];

  if (touched.length > 0 && !opts.force) {
    const dirty = await dirtyPaths(projectRoot, touched);
    if (dirty.length > 0) {
      throw new Error(
        [
          "Refusing to overwrite files that have uncommitted changes:",
          ...dirty.map((f) => `  ${f}`),
          "",
          "Commit or stash them first, or re-run with --force.",
        ].join("\n"),
      );
    }
  }

  // Each write/delete targets a unique path — fan out concurrently.
  await Promise.all(
    writes.map(async ({ file, content, executable }) => {
      const dest = join(projectRoot, file);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, content);
      if (executable) await chmod(dest, 0o755);
      console.log(`  + ${file}`);
    }),
  );

  await Promise.all(
    result.deleted.map(async (file) => {
      await rm(join(projectRoot, file), { force: true });
      console.log(`  - ${file}`);
    }),
  );

  // Write conflict markers into the working tree (skipped in CI mode so the
  // automated PR stays compilable; the manifest still records them).
  if (!opts.skipConflicts) {
    await Promise.all(
      result.conflicts.map(async ({ file, content }) => {
        const dest = join(projectRoot, file);
        await mkdir(dirname(dest), { recursive: true });
        await writeFile(dest, content);
        console.log(`  ! ${file} (conflict markers)`);
      }),
    );
  }

  // Always record conflicts in the manifest so `pnpm groot:resolve` can act on
  // them regardless of whether markers were written to disk. When there are no
  // conflicts, this drops any stale manifest from a previous run.
  await writeManifest(projectRoot, {
    fromVersion: result.fromVersion,
    toVersion: result.toVersion,
    fromCommit: result.fromCommit,
    toCommit: result.toCommit,
    generatedAt: new Date().toISOString(),
    conflicts: result.conflicts.map((c) => ({
      file: c.file,
      hasBase: c.hasBase,
      conflicts: c.conflicts,
      commits: c.commits,
    })),
  });
}

export async function advanceState(
  projectRoot: string,
  cloneDir: string,
  config: SyncConfig,
  target: {
    targetCommit: string;
    version: string | null;
    theirsEntries: TreeEntry[];
  },
): Promise<void> {
  const baseline = await readBaselineInfo(projectRoot);
  const rules = syncRules(config.additional_exclusions);
  const rulesChanged = !isDeepStrictEqual(config.last_sync.rules, rules);
  if (
    baseline === null ||
    rulesChanged ||
    !shaMatches(baseline.boilerplateCommit, target.targetCommit)
  ) {
    await writeBaseline(
      projectRoot,
      cloneDir,
      target.targetCommit,
      target.version,
      target.theirsEntries,
    );
    console.log(`\nUpdated ${BASELINE_REF} → ${target.targetCommit.slice(0, 7)}`);
  }

  const commitChanged = !shaMatches(config.last_sync.commit, target.targetCommit);
  const versionChanged =
    target.version !== null && target.version !== (config.last_sync.version ?? null);
  if (commitChanged || versionChanged || rulesChanged) {
    await saveConfig(projectRoot, {
      ...config,
      last_sync: {
        version: target.version ?? config.last_sync.version,
        commit: target.targetCommit,
        date: new Date().toISOString(),
        rules,
      },
    });
    console.log("Updated .groot/boilerplate-sync.json");
  }
}
