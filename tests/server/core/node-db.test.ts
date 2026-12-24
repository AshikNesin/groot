import { describe, expect, it } from "vite-plus/test";
import type { D1Database } from "@cloudflare/workers-types";
import { drizzle } from "drizzle-orm/d1";
import { bootstrap } from "@groot/core/bootstrap";
import { db, kv } from "@groot/core/database";
import { nodeDb } from "@groot/core/database/node";

const row = (key: string) => ({ key, value: "1" });

// @ts-expect-error The shared handle cannot start a transaction, because D1 has none.
void (() => db.transaction(() => 1));

describe("nodeDb", () => {
  it("runs a sync transaction on the database `db` reads", async () => {
    nodeDb().transaction((tx) => tx.insert(kv).values(row("kept")).run());
    expect(() =>
      nodeDb().transaction((tx) => {
        tx.insert(kv).values(row("rolled-back")).run();
        throw new Error("stop");
      }),
    ).toThrow("stop");

    expect((await db.select().from(kv)).map(({ key }) => key)).toEqual(["kept"]);
  });

  it("refuses a D1 handle", () => {
    bootstrap({ env: { NODE_ENV: "test", LOG_LEVEL: "silent" }, db: drizzle({} as D1Database) });
    expect(() => nodeDb()).toThrow("better-sqlite3");
  });
});
