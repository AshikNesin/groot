/**
 * The datasource provider the generated Prisma client was built for.
 *
 * `prisma generate` bakes the schema's `datasource db { provider = ... }`
 * value into the emitted client config, and the constructor assigns it to
 * the instance as `_activeProvider` before any connection work happens. A
 * probe client pointed at `:memory:` reads that value without touching an
 * application database, keeping the boot-time provider assertion in
 * client.ts free of generated-file imports.
 */
import { PrismaClient } from "../../generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const probe = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: ":memory:" }),
}) as unknown as { _activeProvider?: unknown };

export const generatedProvider: string =
  typeof probe._activeProvider === "string" ? probe._activeProvider : "unknown";
