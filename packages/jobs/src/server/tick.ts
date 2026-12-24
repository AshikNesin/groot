import dayjs from "dayjs";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { Cron } from "croner";
import { db } from "@groot/core/database";
import { config } from "@groot/core/config";
import { logger, logPerformance, waitUntil } from "@groot/core/logger";
import { reportError } from "@groot/core/errors";
import { kv, purgeExpiredKv } from "@groot/core/kv";
import { jobs, jobSchedules, type Job } from "./schema";
import { createJobLogger, flushJobLogs } from "./logger";
import {
  createJobTransitions,
  deleteJobsWhere,
  jobNotRegistered,
  type JobTransitions,
} from "./transitions";
import type { JobHandler, RegisteredJob, TickOptions, TickResult } from "./types";
import { parseJobPayload } from "./validation";

/**
 * The job runner. One pass over the queue (a tick): enqueue due schedules,
 * recover crashed jobs, claim a batch, run it, clean up. Called by the Node
 * poller every few seconds, by the Workers cron trigger every minute, and
 * inline whenever a transition lands a job in `created` and due.
 */

const HOUSEKEEPING_INTERVAL_MS = 10 * 60 * 1000;
/** How long to wait before asking again after another process held the slot. */
const HOUSEKEEPING_RECHECK_MS = 60 * 1000;
const HOUSEKEEPING_KEY = "jobs:housekeeping:lastRunAt";

/**
 * When this process next asks for the housekeeping slot. Per process, next to
 * the kv claim that reads it; `JobRunner.reset()` clears it.
 */
let nextHousekeepingCheck = 0;

/** The inline tick: run what is due now, skip schedules and housekeeping. */
const INLINE_TICK: TickOptions = { schedules: false, housekeeping: false };

function emptyResult(): TickResult {
  return { scheduled: 0, claimed: 0, completed: 0, retried: 0, failed: 0 };
}

/**
 * The runner's one tick slot: `idle`, or `running` a tick. A `runTick()`
 * while running sets `rerun` instead of starting a second tick; when the tick
 * settles the slot goes back to `idle` and, if `rerun` was set, an inline
 * tick starts at once. `stop()` clears `rerun`.
 */
type TickSlot =
  | { status: "idle" }
  | { status: "running"; tick: Promise<TickResult>; rerun: boolean };

/**
 * Owns all runner state: the defined and registered jobs, the in-flight tick
 * and its re-run request, the Node poll timer, and the job transitions wired to
 * nudge this runner. `jobRunner` is the process-wide instance every queue
 * function and the Workers cron use; tests call `jobRunner.reset()` for fresh
 * state.
 */
export class JobRunner {
  /** Every job write goes through these; a due `created` job nudges an inline tick. */
  readonly transitions: JobTransitions = createJobTransitions((job) => this.#nudge(job));

  /** Every `defineJob()` this process loaded. */
  readonly #defined = new Set<RegisteredJob>();
  /** The jobs this process runs, by name. */
  readonly #registered = new Map<string, RegisteredJob>();
  #slot: TickSlot = { status: "idle" };
  #timer: ReturnType<typeof setInterval> | null = null;

  /** `defineJob()` calls this, so `registerJobs()` can tell which jobs it was not given. */
  track(job: RegisteredJob): void {
    this.#defined.add(job);
  }

  /**
   * Register every job this process runs. Throws when two jobs share a name,
   * or when a loaded definition is missing: a queued job that nothing runs
   * would wait forever.
   */
  registerJobs(jobs: readonly RegisteredJob[]): void {
    for (const job of jobs) {
      const holder = this.#registered.get(job.name);
      if (holder && holder !== job) throw new Error(`Two jobs are named "${job.name}".`);
      this.#registered.set(job.name, job);
    }
    const missing = this.unregistered();
    if (missing.length > 0) {
      throw new Error(
        `Jobs are defined but not registered: ${missing.join(", ")}. Add each one to the jobs of a feature that the app lists.`,
      );
    }
  }

  /** The names of loaded definitions that this process does not run. */
  unregistered(): string[] {
    return [...this.#defined]
      .filter((job) => this.#registered.get(job.name) !== job)
      .map((job) => job.name);
  }

  /**
   * Register (or replace) the handler for `name`, with no payload schema.
   * @deprecated Use `defineJob()` and `registerJobs()`.
   */
  register<T, R = unknown>(name: string, handler: JobHandler<T, R>): void {
    this.#registered.set(name, { name, handler });
    logger.debug({ jobName: name }, "Job handler registered");
  }

  handler(name: string): JobHandler | undefined {
    return this.#registered.get(name)?.handler as JobHandler | undefined;
  }

  handlerNames(): string[] {
    return [...this.#registered.keys()];
  }

  /**
   * Throw a `400` when this process runs jobs, but not `name`. A process that
   * registers no jobs only queues them, so it may queue any.
   */
  assertHandles(name: string): void {
    if (this.#registered.size > 0 && !this.#registered.has(name)) {
      throw jobNotRegistered(name, this.handlerNames());
    }
  }

  /** Throw a `400` unless `name` is registered and its schema accepts `data`. */
  async assertAccepts(name: string, data: unknown): Promise<void> {
    const job = this.#registered.get(name);
    if (!job) throw jobNotRegistered(name, this.handlerNames());
    if (job.schema) await parseJobPayload(name, job.schema, data);
  }

  /**
   * Run one tick. While a tick is running, return it and ask for one more
   * pass after it, so a job that became due mid-tick does not wait for the
   * next poll.
   */
  runTick(options: TickOptions = {}): Promise<TickResult> {
    if (this.#slot.status === "running") {
      this.#slot = { ...this.#slot, rerun: true };
      return this.#slot.tick;
    }
    const tick = this.#tick(options)
      .catch((error: unknown) => {
        logger.error({ err: error }, "Job tick failed");
        reportError(error, { component: "jobs" });
        return emptyResult();
      })
      .finally(() => {
        const rerun = this.#slot.status === "running" && this.#slot.rerun;
        this.#slot = { status: "idle" };
        if (rerun) void this.runTick(INLINE_TICK);
      });
    this.#slot = { status: "running", tick, rerun: false };
    return tick;
  }

  /** Resolves when no tick is running, including a re-run a tick asked for. */
  async idle(): Promise<void> {
    while (this.#slot.status === "running") await this.#slot.tick;
  }

  /**
   * Start polling the queue (Node). Jobs must be registered first; with
   * none registered this logs an error and returns, which is only right for a
   * process that enqueues but never runs jobs.
   */
  async start(): Promise<void> {
    if (this.#timer) {
      logger.warn("Job workers already running");
      return;
    }
    if (this.#registered.size === 0) {
      logger.error(
        "No jobs registered — workers NOT started. Call registerJobs() (startWebApp() does) before startWorkers().",
      );
      return;
    }

    const intervalMs = config.jobs.pollIntervalSeconds * 1000;
    this.#timer = setInterval(() => void this.runTick(), intervalMs);
    // Do not keep the process alive for the poller alone.
    if (typeof this.#timer === "object" && "unref" in this.#timer) this.#timer.unref();

    await this.runTick();
    logger.info({ workerCount: this.#registered.size, intervalMs }, "Job workers started");
  }

  /** Stop polling and wait for the in-flight tick; a re-run it asked for is dropped. */
  async stop(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#dropRerun();
    await this.idle();
  }

  /**
   * Fresh state, for tests: stop polling, forget every job, the pending
   * re-run and the housekeeping schedule. A tick already running finishes;
   * `await idle()` first to wait for it.
   */
  reset(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#defined.clear();
    this.#registered.clear();
    this.#dropRerun();
    nextHousekeepingCheck = 0;
  }

  /** Forget a re-run the running tick was asked for; the tick itself finishes. */
  #dropRerun(): void {
    if (this.#slot.status === "running") this.#slot = { ...this.#slot, rerun: false };
  }

  /**
   * A transition landed `job` in `created`, due now. Tick inline when the
   * queue runs inline and a handler can take it: on Workers through the
   * request's `waitUntil` (covering any re-run), on Node as a detached tick.
   */
  #nudge(job: Job): void {
    if (!config.jobs.enabled || !config.jobs.runInline || !this.#registered.has(job.name)) return;
    waitUntil(this.runTick(INLINE_TICK).then(() => this.idle()));
  }

  async #tick(options: TickOptions): Promise<TickResult> {
    const result = emptyResult();
    const now = new Date();

    if (options.schedules ?? true) result.scheduled = await this.#materializeSchedules(now);
    await this.#recoverStuckJobs(now);

    const claimed = await this.transitions.claim(
      this.handlerNames(),
      options.limit ?? config.jobs.batchSize,
      now,
    );
    result.claimed = claimed.length;
    for (const job of claimed) {
      const outcome = await this.#run(job);
      result[outcome] += 1;
    }

    if ((options.housekeeping ?? true) && (await claimHousekeeping(now))) {
      await housekeeping(now);
    }

    return result;
  }

  async #materializeSchedules(now: Date): Promise<number> {
    const schedules = await db.select().from(jobSchedules);
    let enqueued = 0;

    for (const schedule of schedules) {
      const next = nextCronRun(
        schedule.cron,
        schedule.lastRunAt ?? schedule.createdAt,
        schedule.timezone,
      );
      if (!next || next.getTime() > now.getTime()) continue;

      // Compare-and-set so two concurrent ticks never enqueue the same fire.
      const claimed = await db
        .update(jobSchedules)
        .set({ lastRunAt: now })
        .where(
          and(
            eq(jobSchedules.name, schedule.name),
            schedule.lastRunAt
              ? eq(jobSchedules.lastRunAt, schedule.lastRunAt)
              : sql`${jobSchedules.lastRunAt} IS NULL`,
          ),
        )
        .returning({ name: jobSchedules.name });
      if (claimed.length === 0) continue;

      await this.transitions.enqueue({ name: schedule.name, data: schedule.data, runAt: now });
      enqueued += 1;
    }

    return enqueued;
  }

  /**
   * Jobs stuck in `active` past the timeout (a crashed process) time out:
   * the same retry policy, log line and report as a handler failure.
   */
  async #recoverStuckJobs(now: Date): Promise<void> {
    const cutoff = dayjs(now).subtract(config.jobs.activeTimeoutSeconds, "second").toDate();
    const stuck = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.state, "active"), lt(jobs.startedAt, cutoff)));
    // Each timeout is its own compare-and-set, so they can run together.
    await Promise.all(stuck.map((job) => this.transitions.apply(job, { type: "timeout" })));
  }

  async #run(job: Job): Promise<"completed" | "retried" | "failed"> {
    const handler = this.handler(job.name);
    if (!handler) {
      const next = await this.transitions.apply(job, {
        type: "fail",
        error: new Error("No handler registered"),
      });
      return next?.state === "created" ? "retried" : "failed";
    }

    const jobLogger = createJobLogger({ jobId: job.id, jobName: job.name });
    const startTime = Date.now();
    const attempt = job.retryCount + 1;
    jobLogger.info({ data: job.data, attempt }, `Starting job ${job.name}`);

    let data = job.data;
    const schema = this.#registered.get(job.name)?.schema;
    if (schema) {
      try {
        data = await parseJobPayload(job.name, schema, job.data);
      } catch (error) {
        await this.transitions.apply(job, { type: "reject", error });
        return "failed";
      }
    }

    try {
      const output = await handler({
        id: job.id,
        name: job.name,
        data,
        attempt,
        logger: jobLogger,
      });
      const duration = Date.now() - startTime;
      jobLogger.info({ duration: `${duration}ms` }, `Job ${job.name} completed`);
      logPerformance({ operation: `job_${job.name}`, duration, data: { jobId: job.id } });
      await flushJobLogs();
      await this.transitions.apply(job, { type: "succeed", output });
      return "completed";
    } catch (error) {
      const duration = Date.now() - startTime;
      logPerformance({
        operation: `job_${job.name}`,
        duration,
        data: { jobId: job.id, failed: true },
      });
      const next = await this.transitions.apply(job, { type: "fail", error, durationMs: duration });
      return next?.state === "created" ? "retried" : "failed";
    }
  }
}

/** The process-wide runner: job definitions, the poller and the Workers cron all use it. */
export const jobRunner = new JobRunner();

/** Run one tick on `jobRunner`. */
export function runTick(options: TickOptions = {}): Promise<TickResult> {
  return jobRunner.runTick(options);
}

/** Resolves when `jobRunner` has no tick running. */
export function tickInFlight(): Promise<void> {
  return jobRunner.idle();
}

/**
 * True when this tick owns the housekeeping slot. The last run time lives in a
 * kv row, claimed with one compare-and-set upsert, because a Workers isolate
 * starts with empty module state and an in-memory timer alone would let every
 * fresh isolate sweep again. The in-memory check spares the Node poller a
 * query on every tick.
 */
async function claimHousekeeping(now: Date): Promise<boolean> {
  const nowMs = now.getTime();
  if (nowMs < nextHousekeepingCheck) return false;

  const owned = await kv.claim(HOUSEKEEPING_KEY, HOUSEKEEPING_INTERVAL_MS);
  nextHousekeepingCheck = nowMs + (owned ? HOUSEKEEPING_INTERVAL_MS : HOUSEKEEPING_RECHECK_MS);
  return owned;
}

/** Next fire time of a cron expression after `from`, or null when it never fires. */
export function nextCronRun(cron: string, from: Date, timezone?: string | null): Date | null {
  return new Cron(cron, { timezone: timezone ?? undefined }).nextRun(from);
}

/**
 * Delete old finished jobs with their logs, and expired kv entries. Every
 * statement uses an index, so the cost follows what is deleted, not table size.
 */
export async function housekeeping(now: Date = new Date()): Promise<void> {
  const cutoff = dayjs(now).subtract(config.jobs.keepCompletedDays, "day").toDate();
  await deleteJobsWhere(
    and(inArray(jobs.state, ["completed", "cancelled"]), lt(jobs.completedAt, cutoff)),
  );
  await purgeExpiredKv();
}
