import { beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import dayjs from "dayjs";
import { db } from "@groot/core/database";
import { getJobById, jobs, runTick } from "@groot/jobs/server";
import { todos } from "../../../apps/web/src/server/db/schema";
import { todoCleanup, todoSummary } from "../../../apps/web/src/server/api/todo/todo.jobs";
import { api, createTestApp, signIn } from "../helpers";

// The jobs are the ones `startWebApp()` registered in tests/server/setup.ts. A
// job registered here would hide one the app forgot.

const app = createTestApp();
let token: string;

beforeAll(async () => {
  ({ token } = await signIn(app, { isAdmin: true }));
});

beforeEach(async () => {
  await db.delete(jobs);
  await db.delete(todos);
});

const titles = async () => (await db.select().from(todos)).map((todo) => todo.title).sort();

const post = (jobName: string, data: unknown) =>
  api<{ jobId: string }>(app, "/api/v1/jobs", { method: "POST", json: { jobName, data }, token });

describe("todo jobs", () => {
  it("todo-cleanup deletes todos completed long ago only", async () => {
    const old = dayjs().subtract(40, "day").toDate();
    await db.insert(todos).values([
      { title: "old done", completed: true, completedAt: old, createdAt: old, updatedAt: old },
      { title: "old open", completed: false, createdAt: old, updatedAt: old },
      { title: "fresh done", completed: true, completedAt: new Date() },
      // Done long ago, edited today: the edit does not restart the clock.
      { title: "old done, edited", completed: true, completedAt: old, createdAt: old },
    ]);

    const id = await todoCleanup.enqueue({ daysToKeep: 30 });
    await runTick();

    expect(await getJobById(id)).toMatchObject({
      state: "completed",
      output: { deleted: 2, daysToKeep: 30 },
    });
    expect(await titles()).toEqual(["fresh done", "old open"]);
  });

  it("todo-summary reports counts", async () => {
    await db
      .insert(todos)
      .values([{ title: "a", completed: true }, { title: "b" }, { title: "c" }]);
    const id = await todoSummary.enqueue({});
    await runTick();
    expect((await getJobById(id))?.output).toEqual({ total: 3, completed: 1, pending: 2 });
  });
});

describe("todo jobs through the jobs API", () => {
  it("runs a job, with the schema's defaults when the request has no data", async () => {
    const res = await post("todo-cleanup", undefined);
    expect(res.status).toBe(201);
    await runTick();
    expect(await getJobById(res.body.data!.jobId)).toMatchObject({
      state: "completed",
      output: { deleted: 0, daysToKeep: 30 },
    });
  });

  it.each([
    { daysToKeep: "abc" },
    { daysToKeep: { x: 1 } },
    { daysToKeep: -1 },
    { daysToKeep: 1e15 },
  ])("refuses $daysToKeep as daysToKeep and deletes nothing", async (data) => {
    await db.insert(todos).values({ title: "just done", completed: true, completedAt: new Date() });

    const res = await post("todo-cleanup", data);
    expect(res.status).toBe(400);
    expect(res.body.error?.details).toHaveProperty(["data.daysToKeep"]);

    await runTick();
    expect(await titles()).toEqual(["just done"]);
    expect(await db.select().from(jobs)).toEqual([]);
  });

  it("refuses a misspelt field, which used to run with the default", async () => {
    const res = await post("todo-cleanup", { dayToKeep: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error?.message).toContain("dayToKeep");
  });

  it("refuses a job name nobody registered, and names the ones it knows", async () => {
    const created = await post("todo-clenup", {});
    const scheduled = await api(app, "/api/v1/jobs/schedule", {
      method: "POST",
      json: { jobName: "todo-clenup", cron: "0 3 * * *" },
      token,
    });
    for (const res of [created, scheduled]) {
      expect(res.status).toBe(400);
      expect(res.body.error?.code).toBe("JOB_NOT_REGISTERED");
      expect(res.body.error?.message).toContain("todo-cleanup, todo-summary");
    }
    expect(await db.select().from(jobs)).toEqual([]);
  });
});
