import { beforeEach, describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { db } from "@groot/core/database";
import { addJob, getRegisteredHandlers, jobRunner, runTick, jobs } from "@groot/jobs/server";
import { todos } from "../../../apps/web/src/server/db/schema";
import { registerTodoJobs } from "../../../apps/web/src/server/api/todo/todo.jobs";

beforeEach(async () => {
  jobRunner.reset();
  await db.delete(todos);
});

describe("todo jobs", () => {
  it("registers both handlers", () => {
    registerTodoJobs();
    expect(getRegisteredHandlers().sort()).toEqual(["todo-cleanup", "todo-summary"]);
  });

  it("todo-cleanup deletes todos completed long ago only", async () => {
    registerTodoJobs();
    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await db.insert(todos).values([
      { title: "old done", completed: true, completedAt: old, createdAt: old, updatedAt: old },
      { title: "old open", completed: false, createdAt: old, updatedAt: old },
      { title: "fresh done", completed: true, completedAt: new Date() },
      // Done long ago, edited today: the edit does not restart the clock.
      { title: "old done, edited", completed: true, completedAt: old, createdAt: old },
    ]);

    const id = await addJob("todo-cleanup", { daysToKeep: 30 });
    await runTick();

    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    expect(job).toMatchObject({ state: "completed", output: { deleted: 2, daysToKeep: 30 } });
    expect(
      (await db.select({ title: todos.title }).from(todos)).map((t) => t.title).sort(),
    ).toEqual(["fresh done", "old open"]);
  });

  it("todo-summary reports counts", async () => {
    registerTodoJobs();
    await db
      .insert(todos)
      .values([{ title: "a", completed: true }, { title: "b" }, { title: "c" }]);
    const id = await addJob("todo-summary", {});
    await runTick();
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    expect(job?.output).toEqual({ total: 3, completed: 1, pending: 2 });
  });
});
