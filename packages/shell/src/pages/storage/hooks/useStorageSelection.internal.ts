import { useState } from "react";
import type { StorageSelection } from "./useStorageBrowser";
import type { StorageFile } from "./useStorage";

/**
 * Which files of the open folder are picked. `selectionIn` derives the
 * selection from the listing on screen, and `forget` drops keys that left it.
 */
export function useStorageSelection(path: string) {
  // What was picked, and in which folder.
  const [picked, setPicked] = useState<{ folder: string; keys: ReadonlySet<string> }>({
    folder: path,
    keys: new Set(),
  });

  // Leaving the folder forgets its picks (React's "adjust state while
  // rendering" pattern), so coming back does not revive them.
  if (picked.folder !== path) setPicked({ folder: path, keys: new Set() });

  const pick = (next: Iterable<string>) => setPicked({ folder: path, keys: new Set(next) });
  const forget = (gone: string[]) => {
    const goneKeys = new Set(gone);
    setPicked((prev) => ({
      folder: prev.folder,
      keys: new Set([...prev.keys].filter((key) => !goneKeys.has(key))),
    }));
  };

  // Derived, never stored: only files of the listing on screen count.
  const selectionIn = (
    files: StorageFile[],
    removeFiles: (keys: string[]) => Promise<unknown>,
  ): StorageSelection => {
    const fileKeys = files.flatMap((file) => (file.isDirectory ? [] : [file.key]));
    const keys = picked.folder === path ? fileKeys.filter((key) => picked.keys.has(key)) : [];
    const keySet = new Set(keys);
    return {
      keys,
      has: (key) => keySet.has(key),
      toggle: (key) => pick(keySet.has(key) ? keys.filter((k) => k !== key) : [...keys, key]),
      selectAll: () => pick(fileKeys),
      clear: () => pick([]),
      remove: async () => {
        if (keys.length > 0) await removeFiles(keys);
      },
      fileCount: fileKeys.length,
    };
  };

  return { selectionIn, forget };
}
