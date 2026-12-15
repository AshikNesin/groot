import dayjs from "dayjs";
import { and, count, eq, lt } from "drizzle-orm";
import { db } from "@groot/core/database";
import { registerJobHandler, type JobContext } from "@groot/jobs/server";
import { todos } from "../../db/schema";

const TODO_JOB_NAMES = {
  CLEANUP: "todo-cleanup",
  SUMMARY: "todo-summary",
} as const;

type TodoCleanupJobData = { daysToKeep?: number };
type TodoSummaryJobData = { includeCompleted?: boolean };

const DEFAULT_DAYS_TO_KEEP = 30;

/** Delete todos completed more than `daysToKeep` days ago (default 30). */
async function todoCleanupHandler(job: JobContext<TodoCleanupJobData>) {
  const daysToKeep = job.data?.daysToKeep ?? DEFAULT_DAYS_TO_KEEP;
  const cutoff = dayjs().subtract(daysToKeep, "day").toDate();

  const deleted = await db
    .delete(todos)
    .where(and(eq(todos.completed, true), lt(todos.completedAt, cutoff)))
    .returning({ id: todos.id });

  job.logger.info({ deleted: deleted.length, daysToKeep }, "Todo cleanup completed");
  return { deleted: deleted.length, daysToKeep };
}

/** Count todos by status; the result is stored as the job output. */
async function todoSummaryHandler(job: JobContext<TodoSummaryJobData>) {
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
