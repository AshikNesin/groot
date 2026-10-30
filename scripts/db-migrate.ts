#!/usr/bin/env tsx
/**
 * Apply pending Drizzle migrations to the local SQLite database.
 * The Node server also does this on boot; this script is for CI, scripts and
 * one-off runs. For Cloudflare D1 use `pnpm db:migrate:worker`.
 */
import { createSqliteDb } from "@groot/core/database/node";
import { parseEnv } from "@groot/core/env";

const url = parseEnv(process.env).DATABASE_URL;
createSqliteDb(url, { migrationsFolder: "apps/web/drizzle" });
console.log(`✓ Migrations applied to ${url}`);
