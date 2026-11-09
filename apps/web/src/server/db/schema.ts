import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { timestamps } from "@groot/core/database/schema";

/**
 * App-owned tables. This file is the single schema entry point for
 * drizzle-kit (see `drizzle.config.ts`): it re-exports the core and jobs
 * tables so one migration history covers everything.
 */

export const todos = sqliteTable("todos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  /**
   * When the todo was last marked done; null while it is open. The service
   * writes it with `completed`, so `completed` ⇔ `completedAt !== null`.
   */
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  ...timestamps,
});

export type Todo = typeof todos.$inferSelect;
export type NewTodo = typeof todos.$inferInsert;

export * from "@groot/core/database/schema";
export * from "@groot/jobs/server/schema";
