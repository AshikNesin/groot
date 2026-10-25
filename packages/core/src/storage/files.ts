import { Files, type Adapter } from "files-sdk";

/**
 * Storage core: one configured files-sdk `Files` instance for the whole app.
 * The adapter is injected by the runtime entry through `bootstrap({ storage })`:
 * the local filesystem on Node (`storage/node.ts`), an R2 bucket on Workers
 * (`storage/r2.adapter.ts`). Every call site uses the same `files` API.
 */
let instance: Files | null = null;

export function setStorageAdapter(adapter: Adapter): void {
  instance = new Files({ adapter });
}

export function getFiles(): Files {
  if (!instance) {
    throw new Error("Storage is not configured. Pass a `storage` adapter to bootstrap().");
  }
  return instance;
}

/** Lazy proxy so modules can import `files` before bootstrap has run. */
export const files: Files = new Proxy({} as Files, {
  get(_target, prop) {
    const target = getFiles();
    const value = Reflect.get(target as object, prop, target);
    return typeof value === "function"
      ? (value as (...args: unknown[]) => unknown).bind(target)
      : value;
  },
});
