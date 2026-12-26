import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { localStorage } from "@groot/core/storage/node";

/**
 * Count the fs boundary's readdir calls so a folder listing can be proven to
 * read only the folder it lists, instead of walking every nested directory.
 */
const { readdirCalls } = vi.hoisted(() => ({ readdirCalls: [] as string[] }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    readdir: (async (...args: Parameters<typeof actual.readdir>) => {
      readdirCalls.push(String(args[0]));
      return (actual.readdir as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as typeof actual.readdir,
  };
});

const roots: string[] = [];

function fixture(): string {
  const root = mkdtempSync(path.join(tmpdir(), "groot-local-list-"));
  roots.push(root);
  mkdirSync(path.join(root, "docs", "sub", "deep"), { recursive: true });
  mkdirSync(path.join(root, "img"), { recursive: true });
  writeFileSync(path.join(root, "root.txt"), "root");
  writeFileSync(path.join(root, "docs", "a.txt"), "a");
  writeFileSync(path.join(root, "docs", "sub", "b.txt"), "b");
  writeFileSync(path.join(root, "docs", "sub", "deep", "c.txt"), "c");
  writeFileSync(path.join(root, "img", "x.png"), "x");
  return path.resolve(root);
}

afterEach(() => {
  readdirCalls.length = 0;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("local storage folder listing", () => {
  it("reads only the listed folder, not its nested directories", async () => {
    const root = fixture();
    const storage = localStorage(root);

    readdirCalls.length = 0;
    const top = await storage.list({ delimiter: "/" });
    // Reads only the listed folder, never the nested folders docs/sub or
    // docs/sub/deep (the old walk read every directory in the tree).
    expect(readdirCalls).toEqual([root]);
    expect(top.objects.map((object) => object.key)).toEqual(["root.txt"]);
    expect(top.prefixes).toEqual(["docs/", "img/"]);

    readdirCalls.length = 0;
    const docs = await storage.list({ prefix: "docs/", delimiter: "/" });
    expect(readdirCalls).toEqual([path.join(root, "docs")]);
    expect(docs.objects.map((object) => object.key)).toEqual(["docs/a.txt"]);
    expect(docs.prefixes).toEqual(["docs/sub/"]);

    readdirCalls.length = 0;
    const sub = await storage.list({ prefix: "docs/sub/", delimiter: "/" });
    expect(readdirCalls).toEqual([path.join(root, "docs", "sub")]);
    expect(sub.objects.map((object) => object.key)).toEqual(["docs/sub/b.txt"]);
    expect(sub.prefixes).toEqual(["docs/sub/deep/"]);
  });

  it("pages direct entries in key order across files and folders", async () => {
    const root = fixture();
    const storage = localStorage(root);
    const first = await storage.list({ delimiter: "/", limit: 2 });
    expect(first.objects).toEqual([]);
    expect(first.prefixes).toEqual(["docs/", "img/"]);
    expect(first.cursor).toBe("img/");
    const rest = await storage.list({ delimiter: "/", cursor: first.cursor });
    expect(rest.objects.map((object) => object.key)).toEqual(["root.txt"]);
    expect(rest.prefixes).toEqual([]);
    expect(rest.cursor).toBeUndefined();
  });
});
