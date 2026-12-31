/** What one sync run decided for every file: the engine fills it, apply writes it, the report lists it. */

export interface SyncOptions {
  mode: "check" | "apply";
  /** Don't write conflict markers into the working tree (CI); manifest only. */
  skipConflicts: boolean;
  /** Overwrite files even when they have uncommitted git changes. */
  force: boolean;
}

export interface WriteItem {
  file: string;
  content: Buffer | string;
  executable?: boolean;
}

export interface ConflictItem {
  file: string;
  content: string;
  /** Whether the merge had a base. Without one, resolve must not look for it. */
  hasBase: boolean;
  conflicts: number;
  commits: string[];
}

export interface SyncResult {
  fromCommit: string;
  toCommit: string;
  fromVersion: string | null;
  toVersion: string | null;
  changelog: string[];
  breakingChanges: string[];
  autoApply: WriteItem[];
  autoMerged: WriteItem[];
  conflicts: ConflictItem[];
  binaryConflicts: string[];
  deleted: string[];
  reviewDeletions: string[];
  keptLocalDeletions: string[];
  /** Old groot copies that this sync replaces, each in `autoApply` too (see findUnsynced). */
  outdated: string[];
  /** Local versions of files that the last sync may have ignored (see findUnsynced). */
  unconfirmed: string[];
  drift: string[];
  skipped: { immutable: string[]; appSpecific: string[] };
}
