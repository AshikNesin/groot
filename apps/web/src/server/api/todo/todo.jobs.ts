import { and, count, eq, lt } from "drizzle-orm";
import { db } from "@groot/core/database";
import { registerJobHandler, type JobContext } from "@groot/jobs/server";
import { todos } from "../../db/schema";

export const TODO_JOB_NAMES = {
  CLEANUP: "todo-cleanup",
  SUMMARY: "todo-summary",
} as const;

export type TodoCleanupJobData = { daysToKeep?: number };
export type TodoSummaryJobData = { includeCompleted?: boolean };

const DEFAULT_DAYS_TO_KEEP = 30;

/** Delete completed todos older than `daysToKeep` (default 30). */
export async function todoCleanupHandler(job: JobContext<TodoCleanupJobData>) {
  const daysToKeep = job.data?.daysToKeep ?? DEFAULT_DAYS_TO_KEEP;
  const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

  const deleted = await db
    .delete(todos)
    .where(and(eq(todos.completed, true), lt(todos.updatedAt, cutoff)))
    .returning({ id: todos.id });

  job.logger.info({ deleted: deleted.length, daysToKeep }, "Todo cleanup completed");
  return { deleted: deleted.length, daysToKeep };
}

/** Count todos by status; the result is stored as the job output. */
export async function todoSummaryHandler(job: JobContext<TodoSummaryJobData>) {
  const [[{ total }], [{ completed }]] = await Promise.all([
    db.select({ total: count() }).from(todos),
    db.select({ completed: count() }).from(todos).where(eq(todos.completed, true)),
  ]);
  const summary = { total: total!, completed: completed!, pending: total! - completed! };

  job.logger.info(
    { totals: summary, includeCompleted: job.data?.includeCompleted ?? true },
    "Todo summary generated",
  );
  return summary;
}

export function registerTodoJobs(): void {
  registerJobHandler(TODO_JOB_NAMES.CLEANUP, todoCleanupHandler);
  registerJobHandler(TODO_JOB_NAMES.SUMMARY, todoSummaryHandler);
}
