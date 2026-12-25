import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { config, setConfig, type AppConfig } from "@groot/core/config";
import type { Database } from "@groot/core/database";
import { openDatabase } from "../../../apps/web/src/server/db/node";

let image: Buffer | undefined;
let current: BetterSqlite3.Database | undefined;
let bootConfig: AppConfig | undefined;

function openCopy(): Database {
  closeTestDatabase();
  const sqlite = new BetterSqlite3(image!);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  current = sqlite;
  return drizzle(sqlite) as unknown as Database;
}

/**
 * Migrate one in-memory SQLite database per worker, serialize it, and give
 * each test file its own in-memory copy. Calls `boot(db)` to wire the copy
 * into the app (`startWebApp`).
 */
export function freshTestDatabase(boot: (db: Database) => void): void {
  if (!image) {
    const template = openDatabase(":memory:");
    try {
      image = template.$client.serialize();
    } finally {
      template.$client.close();
    }
  }
  boot(openCopy());
  bootConfig = config;
}

/**
 * Reset `config` to the kit's defaults if it is still the object that
 * `startWebApp()` installed at the start of this test file. Leaves explicit
 * `setConfig(overrides)` calls made by the test untouched.
 */
export function resetBootConfigToKitDefaults(): void {
  if (bootConfig && config === bootConfig) {
    setConfig();
  }
}

/** Close the current test file's SQLite connection. */
export function closeTestDatabase(): void {
  if (current?.open) current.close();
  current = undefined;
}
