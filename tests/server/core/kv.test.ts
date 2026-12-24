import { describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { createNamespaceKv, kv, purgeExpiredKv } from "@groot/core/kv";
import { db, kv as kvTable } from "@groot/core/database";

describe("kv", () => {
  it("round-trips JSON values", async () => {
    await kv.set("k1", { count: 3, ok: true });
    expect(await kv.get("k1")).toEqual({ count: 3, ok: true });
    expect(await kv.has("k1")).toBe(true);
    expect(await kv.delete("k1")).toBe(true);
    expect(await kv.delete("k1")).toBe(false);
    expect(await kv.get("k1")).toBeUndefined();
  });

  it("overwrites on set", async () => {
    await kv.set("k2", "a");
    await kv.set("k2", "b");
    expect(await kv.get("k2")).toBe("b");
  });

  it("adds only when no live entry holds the key", async () => {
    expect(await kv.add("k3", "first")).toBe(true);
    expect(await kv.add("k3", "second")).toBe(false);
    expect(await kv.get("k3")).toBe("first");

    await kv.set("k4", "stale", 1);
    vi.setSystemTime(Date.now() + 5);
    expect(await kv.add("k4", "fresh")).toBe(true);
    expect(await kv.get("k4")).toBe("fresh");
  });

  it("matches prefixes case-sensitively and treats LIKE wildcards literally", async () => {
    const store = createNamespaceKv("case:");
    await store.set("user:1", 1);
    await store.set("User:2", 2);
    await store.set("user_3", 3);
    await store.set("u%er:4", 4);
    expect((await store.list("user:")).map((e) => e.key)).toEqual(["user:1"]);
    expect((await store.list("u%")).map((e) => e.key)).toEqual(["u%er:4"]);
    expect(await store.clear("user:")).toBe(1);
    expect(await store.get("User:2")).toBe(2);
    expect(await store.get("user_3")).toBe(3);
    await store.clear();
  });

  it("isolates namespaces and lists by prefix", async () => {
    const a = createNamespaceKv("ns-a");
    const b = createNamespaceKv("ns-b");
    await a.set("shared", "from-a");
    await b.set("shared", "from-b");
    await a.set("other", 1);
    expect(await a.get("shared")).toBe("from-a");
    expect(await b.get("shared")).toBe("from-b");
    expect((await a.list()).map((e) => e.key).sort()).toEqual(["other", "shared"]);
    expect(await a.list("sh")).toEqual([{ key: "shared", value: "from-a" }]);
    expect(await a.clear()).toBe(2);
    expect(await b.get("shared")).toBe("from-b");
  });

  it("expires entries", async () => {
    await kv.set("ttl", "soon", 1);
    await kv.set("keep", "forever");
    vi.setSystemTime(Date.now() + 5);
    expect(await kv.get("ttl")).toBeUndefined();
    await kv.set("ttl2", "soon", 1);
    vi.setSystemTime(Date.now() + 5);
    expect(await purgeExpiredKv()).toBe(1);
    expect(await kv.get("keep")).toBe("forever");
  });

  it("takes a live entry exactly once, even under concurrent takes", async () => {
    await kv.set("once", { code: 7 });
    const results = await Promise.all([kv.take("once"), kv.take("once")]);
    expect(results.filter((r) => r !== undefined)).toEqual([{ code: 7 }]);
    expect(await kv.get("once")).toBeUndefined();
    expect(await kv.take("missing")).toBeUndefined();

    const ns = createNamespaceKv("take-ns");
    await ns.set("k", "v");
    expect(await kv.take("k")).toBeUndefined();
    expect(await ns.take("k")).toBe("v");
  });

  it("loses no update when updates of one key race", async () => {
    const increment = () => kv.update<number>("count", (n) => (n ?? 0) + 1);
    await Promise.all([increment(), increment(), increment()]);
    expect(await kv.get("count")).toBe(3);
    expect(await increment()).toBe(4);
  });

  it("updates an expired entry as a missing one", async () => {
    await kv.set("lapsed", 7, 1);
    vi.setSystemTime(Date.now() + 5);
    expect(await kv.update<number>("lapsed", (n) => (n ?? 0) + 1, 1)).toBe(1);
    vi.setSystemTime(Date.now() + 5);
    expect(await kv.get("lapsed")).toBeUndefined();
  });

  it("refuses an update to something it cannot store, and keeps the entry", async () => {
    await kv.set("kept", 5, 60_000);
    const [before] = await db.select().from(kvTable).where(eq(kvTable.key, "kept"));

    // @ts-expect-error `undefined` is not a stored value.
    await expect(kv.update("kept", () => undefined)).rejects.toThrow("returned undefined");
    // @ts-expect-error a promise is not a stored value.
    await expect(kv.update("kept", () => Promise.resolve(6))).rejects.toThrow("a promise");

    expect(await db.select().from(kvTable).where(eq(kvTable.key, "kept"))).toEqual([before]);
  });

  it("does not take an expired entry", async () => {
    await kv.set("stale", "old", 1);
    vi.setSystemTime(Date.now() + 5);
    expect(await kv.take("stale")).toBeUndefined();
  });

  it("keeps a value written while get() is expiring the old one", async () => {
    // `get` of an expired entry awaits its read, then deletes the row. The
    // window is that await: a `set` that lands there must survive the delete.
    await kv.set("raced", "stale", 1);
    vi.setSystemTime(Date.now() + 5);

    // `get` awaits the result of `.limit(1)`, the last link of its query, so
    // that is where the competing write is made to land. (Earlier links return
    // fresh builders, so wrapping `db.select()` would never see the await.)
    const builder = db.select().from(kvTable).where(eq(kvTable.key, "x")).limit(1);
    const prototype = Object.getPrototypeOf(builder) as { limit: (...args: unknown[]) => unknown };
    const realLimit = prototype.limit;
    let raced = false;
    prototype.limit = function (this: unknown, ...args: unknown[]) {
      const rows = realLimit.apply(this, args);
      if (raced) return rows;
      raced = true;
      return Promise.resolve(rows).then(async (read) => {
        await kv.set("raced", "fresh");
        return read;
      });
    };

    try {
      // What it read had expired, so `get` answers undefined...
      expect(await kv.get("raced")).toBeUndefined();
      // ...but the value written in the meantime is still there.
      expect(await kv.get("raced")).toBe("fresh");
    } finally {
      prototype.limit = realLimit;
    }
  });

  it("claims a key at most once per interval", async () => {
    const MINUTE = 60_000;
    const start = Date.now();
    const at = (minutes: number) => vi.setSystemTime(start + minutes * MINUTE);

    at(0);
    expect(
      await Promise.all([kv.claim("slot", 10 * MINUTE), kv.claim("slot", 10 * MINUTE)]),
    ).toEqual(expect.arrayContaining([true, false]));
    expect(await kv.get("slot")).toBe(start);

    at(9);
    expect(await kv.claim("slot", 10 * MINUTE)).toBe(false);
    expect(await kv.get("slot")).toBe(start);

    at(10);
    expect(await kv.claim("slot", 10 * MINUTE)).toBe(true);
    expect(await kv.get("slot")).toBe(start + 10 * MINUTE);

    // A shorter interval is measured from the same last claim.
    at(11);
    expect(await kv.claim("slot", 2 * MINUTE)).toBe(false);
    at(12);
    expect(await kv.claim("slot", 2 * MINUTE)).toBe(true);
  });
});
