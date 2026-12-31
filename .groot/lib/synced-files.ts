import { fetchFullHistory, type AcquiredRepo } from "./acquire";
import { blobSha, fileVersions, readWorkingFile, type TreeEntry } from "./git";
import { PACKAGE_JSON_FILENAME } from "./package-json-merge";
import { categorizeFile, validateFilePath } from "./patterns";

/** Synced regular files of a tree, keyed by path. */
export function syncedBlobs(entries: TreeEntry[], exclusions: string[]): Map<string, TreeEntry> {
  const synced = new Map<string, TreeEntry>();
  for (const entry of entries) {
    if (entry.type !== "blob" || entry.mode === "120000") continue;
    if (!validateFilePath(entry.path).valid) continue;
    if (categorizeFile(entry.path, exclusions).action === "sync") synced.set(entry.path, entry);
  }
  return synced;
}

/**
 * Files that exist here on a path that the last sync ignored, because the sync
 * rules have grown since. An older engine did not record its rules. Then every
 * path may be one, and the base says "synced, then changed here" about a copy
 * that no sync ever updated.
 *
 * A copy that groot once shipped (`outdated`) has nothing local in it, so it is
 * its own base, unless the child had a newer version and went back. Any other
 * copy (`unconfirmed`) is either a local change or an old version with local
 * changes, and only a person can tell.
 */
export async function findUnsynced(
  projectRoot: string,
  repo: AcquiredRepo,
  theirs: Map<string, TreeEntry>,
  base: Map<string, TreeEntry>,
  baseIsExact: boolean,
): Promise<{ outdated: string[]; unconfirmed: string[] }> {
  const suspects: { path: string; sha: string }[] = [];
  await Promise.all(
    [...theirs.values()].map(async ({ path, sha: theirsSha }) => {
      const baseSha = base.get(path)?.sha;
      if (path === PACKAGE_JSON_FILENAME || (baseIsExact && baseSha)) return;
      const ours = await readWorkingFile(projectRoot, path);
      const sha = ours && blobSha(ours);
      if (sha && sha !== theirsSha && sha !== baseSha) suspects.push({ path, sha });
    }),
  );
  const outdated: string[] = [];
  const unconfirmed: string[] = [];
  if (suspects.length === 0) return { outdated, unconfirmed };

  await fetchFullHistory(repo);
  await Promise.all(
    suspects.map(async ({ path, sha }) => {
      const [shipped, held] = await Promise.all([
        fileVersions(repo.dir, path),
        fileVersions(projectRoot, path),
      ]);
      const at = shipped.indexOf(sha);
      const wentBack = shipped.slice(0, at).some((version) => held.includes(version));
      if (at !== -1 && !wentBack) outdated.push(path);
      // Without a base the file conflicts, which says it louder.
      else if (base.has(path)) unconfirmed.push(path);
    }),
  );
  return { outdated: outdated.sort(), unconfirmed: unconfirmed.sort() };
}
