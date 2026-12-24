/**
 * The jobs API's contract, `jobsContract`, with the types of what it sends: rows
 * of `./schema` with every timestamp as an ISO string. Each row's schema has to
 * name every column, so a new column fails the typecheck here until it does.
 */
import { z } from "zod";
import { defineContract, json } from "@groot/core/contract";
import type { JobState } from "../lifecycle";
import type { Job as JobRow, JobLog as JobLogRow, JobSchedule as JobScheduleRow } from "./schema";

/** A schema for each column of `Row`. */
type Columns<Row> = Record<keyof Row, z.ZodType>;

/**
 * Upper bounds for what one job may ask for. Well above anything the queue
 * does in practice, and they keep a single request from scheduling work that
 * never stops (retries, a delay past the largest valid `Date`) or from
 * crowding out every other job (priority).
 */
const MAX_RETRIES = 100;
/** A year, in seconds: the longest a job may wait to run or between retries. */
const MAX_DELAY_SECONDS = 365 * 24 * 60 * 60;
const MAX_PRIORITY = 1_000_000;
/** Jobs one bulk-rerun may name: one read and one insert each, all at once. */
const MAX_BULK_RERUN = 500;
/** Log lines one request may return: a running job can write without end. */
export const MAX_JOB_LOGS = 500;

const seconds = z.coerce.number<number>().int().min(0).max(MAX_DELAY_SECONDS);

const sendOptionsSchema = z
  .object({
    /** Retries after the first failure. Defaults to `config.jobs.retryLimit`. */
    retryLimit: z.coerce.number<number>().int().min(0).max(MAX_RETRIES).optional(),
    /** Base delay between retries in seconds; doubles each attempt. */
    retryDelaySeconds: seconds.optional(),
    /** Higher runs first. */
    priority: z.coerce.number<number>().int().min(-MAX_PRIORITY).max(MAX_PRIORITY).optional(),
    /** Delay the first run. */
    delaySeconds: seconds.optional(),
    /** Only one pending/active job per name + key. Returns the existing id if present. */
    singletonKey: z.string().min(1).optional(),
  })
  .optional();
export type AddJobOptions = NonNullable<z.infer<typeof sendOptionsSchema>>;

const scheduleOptionsSchema = z
  .object({
    /** IANA timezone for the cron expression. Defaults to the process time zone (UTC on Workers, `TZ` on Node). */
    timezone: z.string().min(1).optional(),
  })
  .optional();
export type ScheduleJobOptions = NonNullable<z.infer<typeof scheduleOptionsSchema>>;

/** Any JSON; the job's own schema checks it. `z.json()` would drop `__proto__` keys and refuse deep nesting. */
const payload = z.custom<z.JSONType>().optional();

export const createJobSchema = z.object({
  jobName: z.string().min(1),
  data: payload,
  options: sendOptionsSchema,
});

export const scheduleJobSchema = z.object({
  jobName: z.string().min(1),
  cron: z.string().min(1),
  data: payload,
  options: scheduleOptionsSchema,
});

export const bulkRerunSchema = z.object({
  jobIds: z.array(z.string().min(1)).min(1).max(MAX_BULK_RERUN),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number<number | string>().int().min(1).max(500).optional(),
  offset: z.coerce.number<number | string>().int().min(0).optional(),
});

export const getJobsSchema = paginationQuerySchema.extend({
  state: z.string().optional(),
  name: z.string().optional(),
  /** Substring of the job's name or id, case-insensitive. */
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});
export type GetJobsOptions = z.infer<typeof getJobsSchema>;

export const getLogsQuerySchema = z.object({
  afterId: z.coerce.number<number | string>().int().min(0).optional(),
  limit: z.coerce.number<number | string>().int().min(1).max(MAX_JOB_LOGS).optional(),
});

/*
 * What a row holds, as JSON has it. The table gives a column its type, so these
 * check nothing: one odd value must not hide the whole list. SQLite keeps an
 * `Infinity` (`retryLimit: Infinity` retries forever), which JSON sends as
 * `null`, like a date past the range of `Date`. A row may also be in a state that
 * this build does not know, or hold `data` from before its job had a schema.
 */
const state = z.custom<JobState>();
const number = z.custom<number>();
const date = z.custom<string>();
const dateOrNull = z.custom<string | null>();

const jobSchema = z.object({
  id: z.string(),
  name: z.string(),
  data: z.unknown(),
  state,
  priority: number,
  retryLimit: number,
  retryCount: number,
  /** Base delay between retries, in seconds (doubles per attempt). */
  retryDelay: number,
  /** Earliest time the job may run (ISO string). */
  runAt: date,
  startedAt: dateOrNull,
  completedAt: dateOrNull,
  createdAt: date,
  /** Handler return value. */
  output: z.unknown(),
  /** Last error message. */
  error: z.string().nullable(),
  singletonKey: z.string().nullable(),
} satisfies Columns<JobRow>);
export type Job = z.infer<typeof jobSchema>;

/** A cron schedule. One per job name. */
const jobScheduleSchema = z.object({
  name: z.string(),
  cron: z.string(),
  data: z.unknown(),
  timezone: z.string().nullable(),
  /** Last time the tick enqueued a job for this schedule (ISO string). */
  lastRunAt: dateOrNull,
  createdAt: date,
  updatedAt: date,
} satisfies Columns<JobScheduleRow>);
export type JobSchedule = z.infer<typeof jobScheduleSchema>;

const jobLogSchema = z.object({
  id: z.number(),
  jobId: z.string(),
  jobName: z.string().nullable(),
  level: z.string(),
  message: z.string(),
  data: z.unknown(),
  timestamp: date,
} satisfies Columns<JobLogRow>);
export type JobLog = z.infer<typeof jobLogSchema>;

/** Jobs in each state. */
const jobStatsSchema = z.object({
  created: z.number(),
  active: z.number(),
  completed: z.number(),
  failed: z.number(),
  cancelled: z.number(),
} satisfies Record<JobState, z.ZodNumber>);
export type JobStats = z.infer<typeof jobStatsSchema>;

/** What happened to one job of a bulk re-run. */
const bulkRerunResultSchema = z.object({
  jobId: z.string(),
  success: z.boolean(),
  newJobId: z.string().optional(),
  error: z.string().optional(),
});
export type BulkRerunResult = z.infer<typeof bulkRerunResultSchema>;

const done = json(z.object({ success: z.boolean() }));

/** Admin-only: `./routes` answers it and `jobsApi` in `@groot/jobs/client` calls it. */
export const jobsContract = defineContract("/jobs", {
  add: {
    route: "POST /",
    body: createJobSchema,
    returns: json(
      z.object({ jobId: z.string(), jobName: z.string(), data: z.unknown().optional() }),
      201,
    ),
  },
  bulkRerun: {
    route: "POST /bulk-rerun",
    body: bulkRerunSchema,
    returns: json(z.array(bulkRerunResultSchema)),
  },

  schedules: { route: "GET /schedule", returns: json(z.array(jobScheduleSchema)) },
  schedule: {
    route: "POST /schedule",
    body: scheduleJobSchema,
    returns: json(jobScheduleSchema, 201),
  },
  unschedule: { route: "DELETE /schedule/:jobName", returns: done },

  stats: { route: "GET /stats", returns: json(jobStatsSchema) },
  available: { route: "GET /available", returns: json(z.object({ jobs: z.array(z.string()) })) },
  purge: { route: "DELETE /state/:state", returns: json(z.object({ count: z.number() })) },
  list: {
    route: "GET /",
    query: getJobsSchema,
    returns: json(z.object({ jobs: z.array(jobSchema), total: z.number() })),
  },

  // `:jobId` is the uuid primary key.
  get: { route: "GET /:jobId", returns: json(jobSchema) },
  logs: {
    route: "GET /:jobId/logs",
    query: getLogsQuerySchema,
    returns: json(z.array(jobLogSchema)),
  },
  remove: { route: "DELETE /:jobId", returns: done },
  retry: { route: "POST /:jobId/retry", returns: done },
  cancel: { route: "POST /:jobId/cancel", returns: done },
  resume: { route: "POST /:jobId/resume", returns: done },
  rerun: { route: "POST /:jobId/rerun", returns: json(z.object({ newJobId: z.string() })) },
});
