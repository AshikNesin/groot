import { z } from "zod";
import { Boom } from "@groot/core/errors";
import type { JobPayloadSchema } from "./types";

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

const seconds = z.coerce.number().int().min(0).max(MAX_DELAY_SECONDS);

const sendOptionsSchema = z
  .object({
    retryLimit: z.coerce.number().int().min(0).max(MAX_RETRIES).optional(),
    retryDelaySeconds: seconds.optional(),
    priority: z.coerce.number().int().min(-MAX_PRIORITY).max(MAX_PRIORITY).optional(),
    delaySeconds: seconds.optional(),
    singletonKey: z.string().min(1).optional(),
  })
  .optional();

const scheduleOptionsSchema = z.object({ timezone: z.string().min(1).optional() }).optional();

export const createJobSchema = z.object({
  jobName: z.string().min(1),
  data: z.unknown().optional(),
  options: sendOptionsSchema,
});

export const scheduleJobSchema = z.object({
  jobName: z.string().min(1),
  cron: z.string().min(1),
  data: z.unknown().optional(),
  options: scheduleOptionsSchema,
});

export const bulkRerunSchema = z.object({
  jobIds: z.array(z.string().min(1)).min(1).max(MAX_BULK_RERUN),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const getJobsSchema = paginationQuerySchema.extend({
  state: z.string().optional(),
  name: z.string().optional(),
  /** Substring of the job's name or id, case-insensitive. */
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const getLogsQuerySchema = z.object({
  afterId: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_JOB_LOGS).optional(),
});

/**
 * Parse a payload as the worker reads it back: the JSON the `data` column
 * holds, with a missing payload as `{}`. Throws a `400`
 * (`JOB_PAYLOAD_INVALID`) that names each refused field.
 */
export async function parseJobPayload<S extends JobPayloadSchema>(
  name: string,
  schema: S,
  data: unknown,
): Promise<z.output<S>> {
  const result = await schema.safeParseAsync(JSON.parse(JSON.stringify(data ?? {})));
  if (result.success) return result.data;
  const details: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const field = ["data", ...issue.path].join(".");
    details[field] = [...(details[field] ?? []), issue.message];
  }
  const reasons = Object.entries(details).map(
    ([field, messages]) => `${field}: ${messages.join(", ")}`,
  );
  throw Boom.badRequest(
    `Invalid payload for job "${name}". ${reasons.join("; ")}`,
    details,
    "JOB_PAYLOAD_INVALID",
  );
}
