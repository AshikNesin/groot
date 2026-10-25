import { rmdir } from "node:fs/promises";
import path from "node:path";
import { fs, type FsAdapter } from "files-sdk/fs";

/** Default upload root for the Node runtime (git-ignored). */
export const LOCAL_UPLOADS_ROOT = "./local/uploads";

/**
 * files-sdk's filesystem adapter, plus pruning of directories left empty by a
 * delete so "folders" disappear from listings the way they do on object stores.
 */
export function localStorage(root: string = LOCAL_UPLOADS_ROOT): FsAdapter {
  const adapter = fs({ root });
  const absoluteRoot = path.resolve(root);

  const pruneEmptyParents = async (key: string): Promise<void> => {
    let dir = path.dirname(path.resolve(absoluteRoot, key));
    while (dir.startsWith(absoluteRoot + path.sep)) {
      try {
        await rmdir(dir); // ENOTEMPTY / ENOENT both mean "stop here"
      } catch {
        return;
      }
      dir = path.dirname(dir);
    }
  };

  return new Proxy(adapter, {
    get(target, prop, receiver) {
      if (prop === "delete") {
        return async (key: string, opts?: Parameters<FsAdapter["delete"]>[1]) => {
          await target.delete(key, opts);
          await pruneEmptyParents(key);
        };
      }
      if (prop === "deleteMany" && target.deleteMany) {
        return async (
          keys: string[],
          opts?: Parameters<NonNullable<FsAdapter["deleteMany"]>>[1],
        ) => {
          const result = await target.deleteMany!(keys, opts);
          for (const key of result.deleted) await pruneEmptyParents(key);
          return result;
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
