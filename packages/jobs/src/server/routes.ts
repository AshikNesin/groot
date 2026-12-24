import { Hono } from "hono";
import { contractRoutes } from "@groot/core/contract-routes";
import type { AppEnv } from "@groot/core/types";
import { requireAdmin } from "@groot/core/session";
import * as queue from "./queue";
import * as queries from "./queries";
import { jobRunner } from "./tick";
import { jobNotFound } from "./transitions";
import { jobsContract } from "./wire-types";

/** The jobs dashboard's API, with no guard of its own: `jobsFeature` puts it behind the admin one. */
export const jobHandlers = contractRoutes(jobsContract, {
  add: async ({ body: { jobName, data, options } }) => {
    await jobRunner.assertAccepts(jobName, data);
    const job = await jobRunner.transitions.enqueue({ ...options, name: jobName, data });
    return { jobId: job.id, jobName, data };
  },
  bulkRerun: async ({ body }) => queue.rerunJobs(body.jobIds),

  schedules: async () => queries.getScheduledJobs(),
  schedule: async ({ body: { jobName, data, cron, options } }) => {
    await jobRunner.assertAccepts(jobName, data);
    return queue.scheduleJob(jobName, data, cron, options);
  },
  unschedule: async ({ params }) => {
    await queue.cancelScheduledJob(params.jobName);
    return { success: true };
  },

  stats: async () => queries.getQueueStats(),
  available: async () => ({ jobs: await queries.getAvailableQueues() }),
  purge: async ({ params }) => ({
    count: await queries.purgeJobsByState({ state: params.state }),
  }),
  list: async ({ query }) => queries.getJobs(query),

  get: async ({ params }) => {
    const job = await queries.getJobById(params.jobId);
    if (!job) throw jobNotFound(params.jobId);
    return job;
  },
  logs: async ({ params, query }) =>
    queries.getJobLogs({ jobId: params.jobId, afterId: query.afterId, limit: query.limit }),
  remove: async ({ params }) => {
    await queue.deleteJob(params.jobId);
    return { success: true };
  },
  retry: async ({ params }) => {
    await queue.retryJob(params.jobId);
    return { success: true };
  },
  cancel: async ({ params }) => {
    await queue.cancelJob(params.jobId);
    return { success: true };
  },
  resume: async ({ params }) => {
    await queue.resumeJob(params.jobId);
    return { success: true };
  },
  rerun: async ({ params }) => ({ newJobId: await queue.rerunJob(params.jobId) }),
});

/**
 * The same API for an app that mounts it by hand behind `requireSession`.
 * @deprecated List `jobsFeature` from `@groot/jobs/server/feature`.
 */
export const jobRoutes = new Hono<AppEnv>().use(requireAdmin).route("/", jobHandlers);
