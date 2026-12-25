#!/usr/bin/env tsx
/**
 * Migrate the local database and seed a few todos. Idempotent. No account is
 * seeded: on a fresh database the app's first-run /setup page creates the
 * first user, whose email and password the person chooses. On Cloudflare,
 * create the first user through /setup or the admin API.
 */
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { db } from "@groot/core/database";
import { startWebApp } from "../apps/web/src/server/app";
import { openDatabase } from "../apps/web/src/server/db/node";
import { todos } from "../apps/web/src/server/db/schema";

/** Boot against `DATABASE_URL` (migrations applied) and seed the local todos. */
export async function seed(): Promise<void> {
  startWebApp({
    env: { LOG_LEVEL: "warn", ...process.env },
    db: (env) => openDatabase(env.DATABASE_URL),
  });

  const [anyTodo] = await db.select({ id: todos.id }).from(todos).limit(1);
  if (!anyTodo) {
    await db.insert(todos).values([
      { title: "Learn Drizzle", completed: true },
      { title: "Build an API", completed: false },
      { title: "Write tests", completed: false },
    ]);
    console.log("   📝 Seeded 3 todos");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  seed().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
