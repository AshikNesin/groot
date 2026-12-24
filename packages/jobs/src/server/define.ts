import type { z } from "zod";
import { scheduleJob } from "./queue";
import type { JobSchedule } from "./schema";
import { jobRunner } from "./tick";
import type {
  JobHandler,
  JobPayloadSchema,
  RegisteredJob,
  ScheduleJobOptions,
  SendJobOptions,
} from "./types";
import { parseJobPayload } from "./validation";

/** A background job, from `defineJob()`. App code queues the job only through this. */
export interface JobDefinition<S extends JobPayloadSchema> extends RegisteredJob {
  readonly schema: S;
  readonly handler: JobHandler<z.output<S>>;
  /** Queue the job. Returns its id (the existing one for a pending `singletonKey`). */
  enqueue(data: z.input<S>, options?: SendJobOptions): Promise<string>;
  /** Create or replace the job's one recurring schedule. */
  schedule(data: z.input<S>, cron: string, options?: ScheduleJobOptions): Promise<JobSchedule>;
}

/**
 * Define a job in one place: its name, the Zod schema of its payload and its
 * handler. List it in the `jobs` of its feature. The app passes those to
 * `registerJobs()`, which throws when a loaded definition is missing.
 *
 * A process that registers no jobs can still queue one. Importing a definition
 * loads what its file imports, so `await import()` a heavy module inside the
 * handler.
 */
export function defineJob<S extends JobPayloadSchema>(
  name: string,
  schema: S,
  handler: JobHandler<z.output<S>>,
): JobDefinition<S> {
  const job: JobDefinition<S> = {
    name,
    schema,
    handler,
    async enqueue(data, options) {
      jobRunner.assertHandles(name);
      await parseJobPayload(name, schema, data);
      return (await jobRunner.transitions.enqueue({ ...options, name, data })).id;
    },
    async schedule(data, cron, options) {
      jobRunner.assertHandles(name);
      await parseJobPayload(name, schema, data);
      return scheduleJob(name, data, cron, options);
    },
  };
  jobRunner.track(job);
  return job;
}
