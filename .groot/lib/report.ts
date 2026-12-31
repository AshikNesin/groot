import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SyncResult } from "./sync-result";

/** `.groot/sync-report.json`: what the last run decided, by file name, for the CLI and CI to print. */

const REPORT_RELATIVE_PATH = ".groot/sync-report.json";

export interface SyncReport {
  fromVersion: string | null;
  toVersion: string | null;
  fromCommit: string;
  toCommit: string;
  changelog: string[];
  breakingChanges: string[];
  autoApply: string[];
  autoMerged: string[];
  conflicts: { file: string; conflicts: number; commits: string[] }[];
  binaryConflicts: string[];
  deleted: string[];
  reviewDeletions: string[];
  keptLocalDeletions: string[];
  outdated: string[];
  unconfirmed: string[];
  drift: string[];
  skipped: { immutable: string[]; appSpecific: string[] };
}

export async function writeSyncReport(projectRoot: string, result: SyncResult): Promise<void> {
  const report: SyncReport = {
    fromVersion: result.fromVersion,
    toVersion: result.toVersion,
    fromCommit: result.fromCommit,
    toCommit: result.toCommit,
    changelog: result.changelog,
    breakingChanges: result.breakingChanges,
    autoApply: result.autoApply.map((f) => f.file),
    autoMerged: result.autoMerged.map((f) => f.file),
    conflicts: result.conflicts.map((c) => ({
      file: c.file,
      conflicts: c.conflicts,
      commits: c.commits,
    })),
    binaryConflicts: result.binaryConflicts,
    deleted: result.deleted,
    reviewDeletions: result.reviewDeletions,
    keptLocalDeletions: result.keptLocalDeletions,
    outdated: result.outdated,
    unconfirmed: result.unconfirmed,
    drift: result.drift,
    skipped: result.skipped,
  };
  await writeFile(join(projectRoot, REPORT_RELATIVE_PATH), JSON.stringify(report, null, 2) + "\n");
}
