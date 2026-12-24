import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import Database from "better-sqlite3";
import { is } from "drizzle-orm";
import { BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db as sharedDb } from "./index";

/**
 * Node-only SQLite driver. Never import this from code that must also run on
 * Workers; the Workers entry binds D1 instead.
 */

/** Resolve `file:./data/dev.db`, a bare path, or `:memory:` to a filesystem path. */
export function resolveSqlitePath(url: string): string {
  if (url === ":memory:" || url === "file::memory:") return ":memory:";
  const stripped = url.replace(/^file:/, "");
  return isAbsolute(stripped) ? stripped : resolve(process.cwd(), stripped);
}

export interface CreateSqliteDbOptions {
  /** Apply pending Drizzle migrations from this folder on open. */
  migrationsFolder?: string;
}

export function createSqliteDb(url: string, options: CreateSqliteDbOptions = {}) {
  const file = resolveSqlitePath(url);
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });

  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");

  const db = drizzle(sqlite);
  if (options.migrationsFolder) {
    if (!existsSync(options.migrationsFolder)) {
      throw new Error(`Migrations folder not found: ${options.migrationsFolder}`);
    }
    migrate(db, { migrationsFolder: options.migrationsFolder });
  }
  return db;
}

export type SqliteDb = ReturnType<typeof createSqliteDb>;

/**
 * `db` as the better-sqlite3 handle, with the sync `transaction()` the shared
 * `Database` type leaves out. Only for an app that never runs on Workers. The
 * transaction callback cannot `await`: better-sqlite3 rejects a promise.
 */
export function nodeDb(): SqliteDb {
  if (!is(sharedDb, BetterSQLite3Database)) {
    throw new Error("nodeDb() needs bootstrap() to have opened a better-sqlite3 database.");
  }
  return sharedDb as SqliteDb;
}
