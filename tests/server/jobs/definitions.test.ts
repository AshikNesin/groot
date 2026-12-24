import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { db } from "@groot/core/database";
import { config } from "@groot/core/config";
import {
  defineJob,
  getJobById,
  getJobLogs,
  getScheduledJobs,
  jobRunner,
  jobSchedules,
  jobs,
  registerJobs,
  rerunJob,
  rerunJobs,
  resumeJob,
  retryJob,
  runTick,
} from "@groot/jobs/server";
import { api, signIn } from "../api/client";
import { createTestApp } from "../api/kit-app";

beforeEach(async () => {
  jobRunner.reset();
  await db.delete(jobs);
  await db.delete(jobSchedules);
});

/** The app's `digest` job today. Its payload used to be `{ user: string }`. */
function defineDigest(ran: unknown[] = []) {
  return defineJob(
    "digest",
    z.object({ userId: z.number().int(), format: z.enum(["html", "text"]).default("html") }),
    (job) => {
      ran.push(job.data);
      return { sent: job.data.userId };
    },
  );
}

/** Put a row in the queue as an earlier release, with no schema, would have. */
async function queuedEarlier(name: string, data: unknown, retryLimit = 3): Promise<string> {
  return (await jobRunner.transitions.enqueue({ name, data, retryLimit, retryDelaySeconds: 0 })).id;
}

describe("defineJob", () => {
  it("runs the handler with the parsed payload, defaults included", async () => {
    const ran: unknown[] = [];
    const digest = defineDigest(ran);
    registerJobs([digest]);

    const id = await digest.enqueue({ userId: 7 });
    expect(await runTick()).toMatchObject({ claimed: 1, completed: 1 });

    expect(ran).toEqual([{ userId: 7, format: "html" }]);
    expect(await getJobById(id)).toMatchObject({ state: "completed", output: { sent: 7 } });
  });

  it("types enqueue() and schedule() from the schema, and refuses the same payloads at run time", async () => {
    const digest = defineDigest();
    registerJobs([digest]);

    // @ts-expect-error a field of the wrong type
    await expect(digest.enqueue({ userId: "7" })).rejects.toThrow("data.userId");
    // @ts-expect-error a missing field
    await expect(digest.enqueue({})).rejects.toThrow("data.userId");
    // @ts-expect-error a field of the wrong type
    await expect(digest.schedule({ userId: "7" }, "0 9 * * *")).rejects.toThrow("data.userId");

    expect(await db.select().from(jobs)).toEqual([]);
    expect(await getScheduledJobs()).toEqual([]);
  });

  it("refuses a payload that JSON changes, instead of failing it when it runs", async () => {
    const since = defineJob("since", z.object({ since: z.date() }), () => undefined);
    registerJobs([since]);
    await expect(since.enqueue({ since: new Date() })).rejects.toThrow("data.since");
  });

  it("schedules a job that the tick then queues and runs", async () => {
    const ran: unknown[] = [];
    const digest = defineDigest(ran);
    registerJobs([digest]);
    await digest.schedule({ userId: 7 }, "* * * * *");

    vi.setSystemTime(Date.now() + 2 * 60 * 1000);
    expect(await runTick()).toMatchObject({ scheduled: 1, completed: 1 });
    expect(ran).toEqual([{ userId: 7, format: "html" }]);
  });
});

describe("a row queued under an old payload shape", () => {
  it("fails once with the reason, never reaches the handler and is not retried", async () => {
    const id = await queuedEarlier("digest", { user: "ada" });
    const later = await queuedEarlier("digest", { userId: 7 });
    const ran: unknown[] = [];
    registerJobs([defineDigest(ran)]);

    expect(await runTick()).toMatchObject({ claimed: 2, completed: 1, failed: 1, retried: 0 });
    expect(await getJobById(id)).toMatchObject({
      state: "failed",
      retryCount: 0,
      error: expect.stringMatching(/^Invalid payload for job "digest"\. data\.userId: /),
    });
    expect(ran).toEqual([{ userId: 7, format: "html" }]);
    expect(await getJobById(later)).toMatchObject({ state: "completed" });
    const errors = (await getJobLogs({ jobId: id })).filter((line) => line.level === "error");
    expect(errors.map((line) => line.message)).toEqual(["Job digest failed"]);

    expect(await runTick()).toMatchObject({ claimed: 0 });
  });

  it("fails when the schema itself throws, and the rest of the batch still runs", async () => {
    const strict = defineJob(
      "strict",
      z.object({ url: z.string().transform((url) => new URL(url).host) }),
      (job) => job.data.url,
    );
    const broken = await queuedEarlier("strict", { url: "not a url" });
    const fine = await queuedEarlier("strict", { url: "https://example.com/a" });
    registerJobs([strict]);

    await runTick();
    expect(await getJobById(broken)).toMatchObject({ state: "failed", error: "Invalid URL" });
    expect(await getJobById(fine)).toMatchObject({ state: "completed", output: "example.com" });
  });
});

describe("a job whose stored payload its schema refuses", () => {
  it("is not put back on the queue", async () => {
    const id = await queuedEarlier("digest", { user: "ada" });
    registerJobs([defineDigest()]);
    await runTick();

    const app = createTestApp();
    const { token } = await signIn(app, { isAdmin: true });
    for (const action of ["rerun", "retry"]) {
      const res = await api(app, `/api/v1/jobs/${id}/${action}`, { method: "POST", token });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({
        code: "JOB_PAYLOAD_INVALID",
        details: { "data.userId": [expect.any(String)] },
      });
    }
    await db.update(jobs).set({ state: "cancelled" });
    await expect(resumeJob(id)).rejects.toThrow("data.userId");
    expect(await db.select().from(jobs)).toMatchObject([{ id, state: "cancelled" }]);
  });
});

describe("registerJobs", () => {
  it("throws for a job that is defined but not registered", () => {
    const digest = defineDigest();
    defineJob("forgotten", z.object({}), () => undefined);
    expect(() => registerJobs([digest])).toThrow(/not registered: forgotten/);
  });

  it("throws when two jobs share a name, listed or not", () => {
    const first = defineDigest();
    const second = defineDigest();
    expect(() => registerJobs([first, second])).toThrow(/named "digest"/);
    expect(() => registerJobs([first])).toThrow(/not registered: digest/);
  });
});

describe("a process that queues jobs but does not run them", () => {
  const saved = { ...config.jobs };
  afterEach(() => Object.assign(config.jobs, saved));

  it("queues a job for the process that does, without running it inline", async () => {
    Object.assign(config.jobs, { enabled: true, runInline: true });
    const ran: unknown[] = [];
    const digest = defineDigest(ran);

    const id = await digest.enqueue({ userId: 7 });
    await jobRunner.idle();
    expect(await getJobById(id)).toMatchObject({ state: "created" });

    registerJobs([digest]);
    await runTick();
    expect(ran).toEqual([{ userId: 7, format: "html" }]);
  });
});

describe("a job whose name is no longer registered", () => {
  it("is not put back on the queue", async () => {
    const failed = await queuedEarlier("retired", {});
    await db.update(jobs).set({ state: "failed" });
    registerJobs([defineDigest()]);

    const refusal = /No job is registered as "retired"\. Registered jobs: digest/;
    await expect(retryJob(failed)).rejects.toThrow(refusal);
    await expect(rerunJob(failed)).rejects.toThrow(refusal);
    expect(await rerunJobs([failed])).toMatchObject([
      { jobId: failed, success: false, error: expect.stringMatching(refusal) },
    ]);
    await db.update(jobs).set({ state: "cancelled" });
    await expect(resumeJob(failed)).rejects.toThrow(refusal);

    expect((await db.select().from(jobs)).map((job) => job.state)).toEqual(["cancelled"]);
  });

  it("answers 400 over the API", async () => {
    const app = createTestApp();
    const { token } = await signIn(app, { isAdmin: true });
    const id = await queuedEarlier("retired", {});
    await db.update(jobs).set({ state: "completed" });
    registerJobs([defineDigest()]);

    const res = await api(app, `/api/v1/jobs/${id}/rerun`, { method: "POST", token });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe("JOB_NOT_REGISTERED");
  });
});
