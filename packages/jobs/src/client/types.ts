/**
 * Client-facing job types. The request options and the response shapes are the
 * types of `jobsContract` (`@groot/jobs/server/wire-types`), re-exported here so
 * existing imports from `@groot/jobs/client/types` keep working.
 */
import type { JobSchedule } from "../server/wire-types";

/**
 * A registered job/queue name. Generic string — project-specific job names
 * live with their handlers (e.g. apps/web/src/server/api/todo/todo.jobs.ts).
 */
export type JobName = string;

export type { JobAction, JobState } from "../lifecycle";
export type {
  AddJobOptions,
  BulkRerunResult,
  Job,
  JobLog,
  JobSchedule,
  JobStats,
  ScheduleJobOptions,
} from "../server/wire-types";

/** Dashboard-side name for a {@link JobSchedule} row. */
export type ScheduledJob = JobSchedule;
