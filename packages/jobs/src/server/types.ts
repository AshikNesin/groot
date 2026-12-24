import type { ZodType } from "zod";
import type { Logger } from "@groot/core/logger";
import type { AddJobOptions } from "./wire-types";

export type { Job, NewJob, JobSchedule, JobLog } from "./schema";
export type { JobAction, JobState } from "../lifecycle";
export type { BulkRerunResult, GetJobsOptions, JobStats, ScheduleJobOptions } from "./wire-types";

/** What a handler receives. */
export interface JobContext<T = unknown> {
  id: string;
  name: string;
  data: T;
  /** 1 for the first run, 2 for the first retry, ... */
  attempt: number;
  /** Logs to the console and to `job_logs` (info and above). */
  logger: Logger;
}

/** A handler may return a JSON-serialisable value; it is stored as the job's `output`. */
export type JobHandler<T = unknown, R = unknown> = (job: JobContext<T>) => Promise<R> | R;

/** A payload is an object, so a later version can add a field to it. */
export type JobPayloadSchema = ZodType<object, object>;

/** What the runner needs of a job. `registerJobHandler()` leaves out the schema. */
export interface RegisteredJob {
  readonly name: string;
  readonly schema?: JobPayloadSchema;
  readonly handler: JobHandler<never>;
}

/** What the API accepts, plus `runAt`. */
export interface SendJobOptions extends AddJobOptions {
  /** Absolute alternative to `delaySeconds`. */
  runAt?: Date;
}

export interface JobQueryResponse {
  jobs: import("./schema").Job[];
  total: number;
}

export interface TickOptions {
  /** Max jobs to claim. Defaults to `config.jobs.batchSize`. */
  limit?: number;
  /** Enqueue due schedules first. Default true. */
  schedules?: boolean;
  /** Run periodic cleanup. Default true. */
  housekeeping?: boolean;
}

export interface TickResult {
  scheduled: number;
  claimed: number;
  completed: number;
  retried: number;
  failed: number;
}
