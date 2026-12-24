import { beforeEach, describe, expect, it } from "vite-plus/test";
import { createApp } from "@groot/core/app";
import { requireSession } from "@groot/core/session";
import { sql } from "drizzle-orm";
import { db } from "@groot/core/database";
import {
  addJob,
  createJobLogger,
  flushJobLogs,
  jobRoutes,
  jobRunner,
  jobs,
  registerJobHandler,
  runTick,
} from "@groot/jobs/server";
import { api, signIn } from "../api/client";
import { createTestApp } from "../api/kit-app";

const app = createTestApp();
let token: string;

/** A session that is signed in but not an admin. */
let memberToken: string;

beforeEach(async () => {
  jobRunner.reset();
  registerJobHandler("report", () => ({ ok: true }));
  if (!token) ({ token } = await signIn(app, { isAdmin: true }));
  memberToken ??= (await signIn(app)).token;
});

describe("jobs API", () => {
  it("refuses a signed-in non-admin where an app mounts jobRoutes by hand", async () => {
    const byHand = createApp({
      routes(target) {
        target.use(requireSession);
        target.route("/jobs", jobRoutes);
      },
    });
    expect((await api(byHand, "/jobs/stats", { token: memberToken })).status).toBe(403);
    expect((await api(byHand, "/jobs/stats", { token })).status).toBe(200);
  });

  it("is an admin API: a signed-in non-admin gets 403 on every route", async () => {
    const jobId = (
      await api<{ jobId: string }>(app, "/api/v1/jobs", {
        method: "POST",
        json: { jobName: "report" },
        token,
      })
    ).body.data!.jobId;
    await api(app, "/api/v1/jobs/schedule", {
      method: "POST",
      json: { jobName: "report", cron: "0 9 * * *" },
      token,
    });

    // Every route the router declares: reads, writes and deletes alike.
    const as = (method: string, path: string, json?: unknown) =>
      api(app, path, { method, json, token: memberToken });
    const refused = [
      await as("GET", "/api/v1/jobs"),
      await as("GET", "/api/v1/jobs/stats"),
      await as("GET", "/api/v1/jobs/available"),
      await as("GET", "/api/v1/jobs/schedule"),
      await as("GET", `/api/v1/jobs/${jobId}`),
      await as("GET", `/api/v1/jobs/${jobId}/logs`),
      await as("POST", "/api/v1/jobs", { jobName: "report" }),
      await as("POST", "/api/v1/jobs/bulk-rerun", { jobIds: [jobId] }),
      await as("POST", "/api/v1/jobs/schedule", { jobName: "report", cron: "0 9 * * *" }),
      await as("DELETE", "/api/v1/jobs/schedule/report"),
      await as("DELETE", "/api/v1/jobs/state/created"),
      await as("DELETE", `/api/v1/jobs/${jobId}`),
      await as("POST", `/api/v1/jobs/${jobId}/retry`),
      await as("POST", `/api/v1/jobs/${jobId}/cancel`),
      await as("POST", `/api/v1/jobs/${jobId}/resume`),
      await as("POST", `/api/v1/jobs/${jobId}/rerun`),
    ];
    for (const res of refused) expect(res.status).toBe(403);

    // Nothing the member tried went through.
    const stats = await api<Record<string, number>>(app, "/api/v1/jobs/stats", { token });
    expect(stats.body.data).toMatchObject({ created: 1, cancelled: 0 });
    expect(
      (await api<Array<{ name: string }>>(app, "/api/v1/jobs/schedule", { token })).body.data,
    ).toHaveLength(1);

    // Leave the queue empty for the tests that follow.
    await api(app, "/api/v1/jobs/schedule/report", { method: "DELETE", token });
    await api(app, `/api/v1/jobs/${jobId}`, { method: "DELETE", token });
  });

  it("validates payloads", async () => {
    expect(
      (await api(app, "/api/v1/jobs", { method: "POST", json: { jobName: "" }, token })).status,
    ).toBe(400);
    expect((await api(app, "/api/v1/jobs", { method: "POST", json: {}, token })).status).toBe(400);
    expect(
      (
        await api(app, "/api/v1/jobs/schedule", {
          method: "POST",
          json: { jobName: "report" },
          token,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api(app, "/api/v1/jobs/schedule", {
          method: "POST",
          json: { jobName: "report", cron: "bad" },
          token,
        })
      ).status,
    ).toBe(400);
    expect(
      (await api(app, "/api/v1/jobs/bulk-rerun", { method: "POST", json: { jobIds: [] }, token }))
        .status,
    ).toBe(400);
    expect((await api(app, "/api/v1/jobs?state=bogus", { token })).status).toBe(400);
    // Query coercion: strings become numbers, out-of-range values are rejected
    expect((await api(app, "/api/v1/jobs?limit=10&offset=5", { token })).status).toBe(200);
    expect((await api(app, "/api/v1/jobs?limit=0", { token })).status).toBe(400);
    // Option coercion: "2" becomes retryLimit 2 on the stored job
    const coerced = await api<{ jobId: string }>(app, "/api/v1/jobs", {
      method: "POST",
      json: { jobName: "report", options: { retryLimit: "2" } },
      token,
    });
    expect(coerced.status).toBe(201);
    const coercedJob = await api<{ retryLimit: number }>(
      app,
      `/api/v1/jobs/${coerced.body.data!.jobId}`,
      { token },
    );
    expect(coercedJob.body.data?.retryLimit).toBe(2);
    // Keep the database empty for the tests that follow.
    await api(app, `/api/v1/jobs/${coerced.body.data!.jobId}`, { method: "DELETE", token });
    expect(
      (
        await api(app, "/api/v1/jobs", {
          method: "POST",
          json: { jobName: "report", options: { retryLimit: -1 } },
          token,
        })
      ).status,
    ).toBe(400);
  });

  it("refuses options with no upper bound, which could grow or stall the queue", async () => {
    // Each is refused; the same value one step inside the limit is accepted,
    // so the limit is the reason and not the shape of the request.
    const within: Record<string, number> = {
      retryLimit: 100,
      retryDelaySeconds: 1000,
      priority: 1_000_000,
      delaySeconds: 1000,
    };
    const beyond: Record<string, number>[] = [
      { retryLimit: 101 },
      { retryLimit: 1_000_000 },
      { retryDelaySeconds: 31_536_001 }, // over a year
      { delaySeconds: 31_536_001 },
      { delaySeconds: 1e15 }, // past the largest valid Date
      { priority: 1_000_001 },
      { priority: -1_000_001 },
    ];
    const create = (options: Record<string, number>) =>
      api(app, "/api/v1/jobs", { method: "POST", json: { jobName: "report", options }, token });

    expect((await create(within)).status).toBe(201);
    try {
      for (const option of beyond) {
        const res = await create(option);
        expect(res.status, JSON.stringify(option)).toBe(400);
        // The refusal names the field by its path in the request body.
        const field = `options.${Object.keys(option)[0]!}`;
        expect(res.body.error?.details, JSON.stringify(option)).toHaveProperty(field);
      }
    } finally {
      // Leave the queue as the other tests expect it.
      await api(app, "/api/v1/jobs/state/created", { method: "DELETE", token });
    }
  });

  it("bounds how many jobs one bulk-rerun may name", async () => {
    // One read and one insert per id, all at once.
    const ids = Array.from({ length: 501 }, () => crypto.randomUUID());
    const refused = await api(app, "/api/v1/jobs/bulk-rerun", {
      method: "POST",
      json: { jobIds: ids },
      token,
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error?.details).toHaveProperty("jobIds");

    // At the limit the request is valid; the ids simply name no job.
    const accepted = await api<Array<{ jobId: string; success: boolean }>>(
      app,
      "/api/v1/jobs/bulk-rerun",
      {
        method: "POST",
        json: { jobIds: ids.slice(0, 500) },
        token,
      },
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toHaveLength(500);
  });

  it("creates, lists, inspects and acts on jobs", async () => {
    const created = await api<{ jobId: string }>(app, "/api/v1/jobs", {
      method: "POST",
      json: { jobName: "report", data: { week: 42 }, options: { retryLimit: 1 } },
      token,
    });
    expect(created.status).toBe(201);
    const jobId = created.body.data!.jobId;

    const stats = await api<Record<string, number>>(app, "/api/v1/jobs/stats", { token });
    expect(stats.body.data).toMatchObject({
      created: 1,
      active: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    });

    await runTick();

    const job = await api<{ state: string; output: unknown }>(app, `/api/v1/jobs/${jobId}`, {
      token,
    });
    expect(job.body.data).toMatchObject({ state: "completed", output: { ok: true } });
    const unknown = await api(app, "/api/v1/jobs/00000000-0000-0000-0000-000000000000", { token });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error?.code).toBe("JOB_NOT_FOUND");

    const logs = await api<Array<{ message: string }>>(app, `/api/v1/jobs/${jobId}/logs`, {
      token,
    });
    expect(logs.body.data?.map((l) => l.message)).toContain("Starting job report");

    const list = await api<{ jobs: Array<{ id: string }>; total: number }>(
      app,
      "/api/v1/jobs?state=completed&name=report",
      { token },
    );
    expect(list.body.data?.total).toBe(1);
    expect(
      (await api<{ jobs: string[] }>(app, "/api/v1/jobs/available", { token })).body.data?.jobs,
    ).toContain("report");

    const rerun = await api<{ newJobId: string }>(app, `/api/v1/jobs/${jobId}/rerun`, {
      method: "POST",
      token,
    });
    expect(rerun.status).toBe(200);
    const cancelled = await api(app, `/api/v1/jobs/${rerun.body.data!.newJobId}/cancel`, {
      method: "POST",
      token,
    });
    expect(cancelled.status).toBe(200);
    const cancelAgain = await api(app, `/api/v1/jobs/${rerun.body.data!.newJobId}/cancel`, {
      method: "POST",
      token,
    });
    expect(cancelAgain.status).toBe(400);

    const bulk = await api<Array<{ jobId: string; success: boolean; newJobId?: string }>>(
      app,
      "/api/v1/jobs/bulk-rerun",
      { method: "POST", json: { jobIds: [jobId, rerun.body.data!.newJobId] }, token },
    );
    expect(bulk.body.data).toMatchObject([
      { jobId, success: true, newJobId: expect.any(String) },
      { jobId: rerun.body.data!.newJobId, success: false },
    ]);

    const purged = await api<{ count: number }>(app, "/api/v1/jobs/state/cancelled", {
      method: "DELETE",
      token,
    });
    expect(purged.body.data).toEqual({ count: 1 });

    expect((await api(app, `/api/v1/jobs/${jobId}`, { method: "DELETE", token })).status).toBe(200);
    expect((await api(app, `/api/v1/jobs/${jobId}`, { token })).status).toBe(404);
  });

  it("lists a job whose limits are not finite, and the jobs beside it", async () => {
    const plain = await addJob("report", {});
    const forever = await addJob(
      "report",
      {},
      { retryLimit: Infinity, retryDelaySeconds: Infinity, priority: Infinity },
    );

    const list = await api<{ jobs: { id: string }[] }>(app, "/api/v1/jobs", { token });
    expect(list.status).toBe(200);
    expect(list.body.data!.jobs.map((job) => job.id)).toEqual(
      expect.arrayContaining([plain, forever]),
    );
    const one = await api(app, `/api/v1/jobs/${forever}`, { token });
    expect(one.status).toBe(200);
    // JSON has no `Infinity`.
    expect(one.body.data).toMatchObject({ retryLimit: null, retryDelay: null, priority: null });
  });

  it("lists a job whose data is not JSON as the text it holds, and the jobs beside it", async () => {
    const beside = await addJob("report", {});
    await db.insert(jobs).values({
      id: "broken",
      name: "report",
      data: sql`'{"half": '`,
      runAt: new Date(0),
    });

    const list = await api<{ jobs: { id: string }[] }>(app, "/api/v1/jobs", { token });
    expect(list.status).toBe(200);
    expect(list.body.data!.jobs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: beside, data: {} }),
        expect.objectContaining({ id: "broken", data: '{"half": ' }),
      ]),
    );
  });

  it("caps how many logs one request returns", async () => {
    const jobId = await addJob("report", {});
    const log = createJobLogger({ jobId, jobName: "report" });
    for (let i = 0; i < 6; i += 1) log.info({ i }, `line ${i}`);
    await flushJobLogs();
    const all = await api<Array<{ id: number; message: string }>>(
      app,
      `/api/v1/jobs/${jobId}/logs`,
      { token },
    );
    expect(all.body.data).toHaveLength(6);
    // `limit` windows the page after `afterId`; past the cap it is a 400.
    const windowed = await api<Array<{ message: string }>>(
      app,
      `/api/v1/jobs/${jobId}/logs?limit=2&afterId=${all.body.data![0]!.id}`,
      { token },
    );
    expect(windowed.status).toBe(200);
    expect(windowed.body.data?.map((l) => l.message)).toEqual(["line 1", "line 2"]);
    expect((await api(app, `/api/v1/jobs/${jobId}/logs?limit=0`, { token })).status).toBe(400);
    expect((await api(app, `/api/v1/jobs/${jobId}/logs?limit=501`, { token })).status).toBe(400);
    await api(app, `/api/v1/jobs/${jobId}`, { method: "DELETE", token });
  });

  it("manages schedules", async () => {
    const created = await api(app, "/api/v1/jobs/schedule", {
      method: "POST",
      json: { jobName: "report", cron: "0 9 * * *", data: { weekly: true } },
      token,
    });
    expect(created.status).toBe(201);
    const edited = await api(app, "/api/v1/jobs/schedule", {
      method: "POST",
      json: { jobName: "report", cron: "0 10 * * *", data: { weekly: false } },
      token,
    });
    expect(edited.body.data).toMatchObject({ cron: "0 10 * * *", data: { weekly: false } });
    expect(
      (
        await api(app, "/api/v1/jobs/schedule/report", {
          method: "PUT",
          json: { cron: "0 10 * * *" },
          token,
        })
      ).status,
    ).toBe(404);
    const list = await api<Array<{ name: string }>>(app, "/api/v1/jobs/schedule", { token });
    expect(list.body.data?.map((s) => s.name)).toEqual(["report"]);
    expect(
      (await api(app, "/api/v1/jobs/schedule/report", { method: "DELETE", token })).status,
    ).toBe(200);
    expect(
      (await api(app, "/api/v1/jobs/schedule/report", { method: "DELETE", token })).status,
    ).toBe(404);
  });
});
