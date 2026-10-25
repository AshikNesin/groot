/**
 * Vitest setup for server tests: a fresh in-memory SQLite database per test
 * file (migrations applied), in-memory file storage, jobs disabled so tests
 * drive `runTick()` explicitly, silent logs.
 */
import { memory } from "files-sdk/memory";
import { bootstrap } from "@groot/core/bootstrap";
import { createSqliteDb } from "@groot/core/database/node";

process.env.NODE_ENV = "test";

bootstrap({
  env: { ...process.env, NODE_ENV: "test", DATABASE_URL: ":memory:" },
  config: { jobs: { enabled: false }, logging: { level: "silent" } },
  db: createSqliteDb(":memory:", { migrationsFolder: "apps/web/drizzle" }),
  storage: memory(),
  prettyLogs: false,
});
