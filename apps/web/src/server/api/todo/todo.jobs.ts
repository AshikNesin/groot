import { z } from "zod";
import dayjs from "dayjs";
import { and, count, eq, lt } from "drizzle-orm";
import { db } from "@groot/core/database";
import { defineJob } from "@groot/jobs/server";
import { todos } from "../../db/schema";

/** Delete todos completed more than `daysToKeep` days ago. */
export const todoCleanup = defineJob(
  "todo-cleanup",
  z.strictObject({ daysToKeep: z.number().int().min(0).max(36_500).default(30) }),
  async (job) => {
    const { daysToKeep } = job.data;
    const cutoff = dayjs().subtract(daysToKeep, "day").toDate();

    const deleted = await db
      .delete(todos)
      .where(and(eq(todos.completed, true), lt(todos.completedAt, cutoff)))
      .returning({ id: todos.id });

    job.logger.info({ deleted: deleted.length, daysToKeep }, "Todo cleanup completed");
    return { deleted: deleted.length, daysToKeep };
  },
);

/** Count todos by status; the result is stored as the job output. */
export const todoSummary = defineJob(
  "todo-summary",
  z.strictObject({ includeCompleted: z.boolean().default(true) }),
  async (job) => {
    const [[{ total }], [{ completed }]] = await Promise.all([
      db.select({ total: count() }).from(todos),
      db.select({ completed: count() }).from(todos).where(eq(todos.completed, true)),
    ]);
    const summary = { total: total!, completed: completed!, pending: total! - completed! };

    job.logger.info(
      { totals: summary, includeCompleted: job.data.includeCompleted },
      "Todo summary generated",
    );
    return summary;
  },
);
