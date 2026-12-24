import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";

// biome-ignore lint/suspicious/noExplicitAny: driver result types differ between sync and async drivers
type AnySqliteDatabase = BaseSQLiteDatabase<"sync" | "async", any, Record<string, never>>;

/** Every driver's method is assignable to it. Calling it is a type error that prints `Fix`. */
type Uncallable<Fix extends string> = Record<never, Fix>;

/**
 * The Drizzle database handle. One SQLite dialect, two drivers:
 *
 * - Node: better-sqlite3 (`createSqliteDb()` in `./node`), sync driver
 * - Cloudflare Workers: D1 (`drizzle(env.DB)` from `drizzle-orm/d1`), async driver
 *
 * Both are awaited the same way, so application code is driver-agnostic as
 * long as it stays on the query builder (`db.select()`, `db.insert()`, ...).
 * D1 has no transactions, so `db.transaction()` does not compile. An app that
 * runs only on Node gets one from `nodeDb()` in `./node`.
 *
 * `db` is a live binding assigned by `bootstrap()` before the first request.
 */
export interface Database extends Omit<AnySqliteDatabase, "transaction"> {
  transaction: Uncallable<"D1 has no transactions. Use one statement with RETURNING, a compare-and-set update (WHERE on the expected old value), or an idempotent retry. An app that runs only on Node calls nodeDb() from @groot/core/database/node.">;
}

export let db: Database;

export function setDb(instance: Database): void {
  db = instance;
}

export * from "./schema";
