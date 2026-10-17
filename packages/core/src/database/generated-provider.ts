/**
 * The datasource provider the generated Prisma client was built for.
 *
 * `prisma generate` bakes the schema's `datasource db { provider = ... }`
 * value into the emitted client config, and the constructor assigns it to
 * the instance as `_activeProvider` before any connection work. This module
 * constructs one throwaway client against `:memory:` to read that value for
 * TESTS, which need to know the checkout's engine without touching a real
 * database. The boot path does not use it: client.ts reads `_activeProvider`
 * off the real instance it builds, which works in dev and inside the
 * production bundle alike, where no filesystem path into the generated
 * sources is guaranteed to exist.
 */
import { PrismaClient } from "../../generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const probe = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: ":memory:" }),
}) as unknown as { _activeProvider?: unknown };

export const generatedProvider: string =
  typeof probe._activeProvider === "string" ? probe._activeProvider : "unknown";
