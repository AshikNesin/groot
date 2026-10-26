/**
 * honker adapter — the SQLite job queue implementation.
 *
 * Wraps `@russellthehippo/honker-node`, a durable SQLite-backed queue with
 * retries, visibility timeouts, dead-letter rows, and cron scheduling. Selected
 * when a non-postgres (file:) DATABASE_URL.
 *
 * honker is push-driven: workers claim jobs via an async iterator woken by
 * `PRAGMA data_version` changes, so there is no polling loop in app code. Jobs
 * are stored in the `_honker_live` / `_honker_dead` tables inside the same
 * SQLite file as the app data. Because honker's job `id` is an integer and the
 * rest of the package (plus the client dashboard) uses string IDs, IDs are
 * stringified on the way out.
 *
 * The dashboard queries use direct SQL reads against `_honker_live` /
 * `_honker_dead` and map honker's column set into the {@link QueueJob} shape.
 * Fields honker has no analogue for (singleton key, keep-until, policy) are
 * filled with nulls/empty strings to stay shape-compatible with the pg-boss
 * adapter — the dashboard renders them as "—" regardless.
 */
import honkerDefault, {
  type Database as HonkerDb,
  type JsonValue,
  type ClaimWaker,
} from "@russellthehippo/honker-node";
// honker-node ships as CommonJS with no `exports` map, so ESM named value
// imports (e.g. `open`) don't resolve. The default import is the whole module
// object; type-only named imports are erased at runtime and work fine.
const openHonker = honkerDefault.open;

/**
 * Claim lease for a running job. honker re-delivers a job whose claim lapses,
 * so `work()` heartbeats the claim while the handler runs; the lease only
 * bounds how long a crashed worker's job stays invisible before a retry.
 */
const VISIBILITY_TIMEOUT_S = 30;
const HEARTBEAT_INTERVAL_MS = (VISIBILITY_TIMEOUT_S * 1000) / 3;
import { resolveSqlitePath } from "@groot/core/database/client";
import { env } from "@groot/core/env";
import { logger } from "@groot/core/logger";
import { defaultJobOptions } from "./config";
import { isValidJobState, VALID_JOB_STATES } from "./constants";
import type {
  JobContext,
  JobQueueAdapter,
  QueueJob,
  ScheduleJobOptions,
  SendJobOptions,
  WorkOptions,
} from "./adapter";
import type { GetJobsOptions } from "./types";

// honker's query() returns Array<Record<string, any>>. These interfaces describe
// the rows we read; we cast through unknown since the runtime shape matches.
interface HonkerJobRow {
  id: number;
  queue: string;
  payload: string | null;
  state: string;
  priority: number;
  run_at: number | null;
  worker_id: string | null;
  claim_expires_at: number | null;
  attempts: number;
  max_attempts: number;
  created_at: number;
  expires_at: number | null;
}

interface HonkerDeadRow {
  id: number;
  queue: string;
  payload: string | null;
  priority: number;
  run_at: number | null;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  created_at: number;
  died_at: number;
}

interface HonkerScheduleRow {
  name: string;
  queue: string;
  cron_expr: string;
  payload: string | null;
  priority: number;
  expires_s: number | null;
  next_fire_at: number;
  enabled: boolean;
  max_attempts: number;
}

/** Map honker's internal state names onto the dashboard's pg-boss vocabulary. */
function mapState(state: string): string {
  switch (state) {
    case "pending":
      return "created";
    case "processing":
      return "active";
    case "done":
      return "completed";
    case "dead":
      return "failed";
    default:
      return state;
  }
}

/** Reverse of {@link mapState}: dashboard state → honker internal state.
 * Used when translating dashboard filter values into SQL WHERE clauses. */
function toHonkerState(state: string): string {
  switch (state) {
    case "created":
      return "pending";
    case "active":
      return "processing";
    case "completed":
      return "done";
    case "failed":
      return "dead";
    default:
      return state;
  }
}

function parsePayload(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : { value: parsed };
  } catch {
    return { raw };
  }
}

function toIso(unix: number | null): string {
  if (!unix) return "";
  return new Date(unix * 1000).toISOString();
}

function normalizeHonkerJob(row: HonkerJobRow): QueueJob {
  return {
    id: String(row.id),
    name: row.queue,
    data: parsePayload(row.payload),
    state: mapState(row.state),
    priority: row.priority ?? 0,
    retrylimit: row.max_attempts ?? 0,
    retrycount: Math.max(0, (row.attempts ?? 0) - 1),
    retrydelay: 0,
    retrybackoff: false,
    startafter: toIso(row.run_at),
    startedon: row.state === "processing" ? toIso(row.claim_expires_at) : null,
    singletonkey: null,
    singletonon: null,
    expirein: row.expires_at ? toIso(row.expires_at) : "",
    createdon: toIso(row.created_at),
    completedon: row.state === "done" ? toIso(row.run_at) : null,
    keepuntil: "",
    output: null,
    deadletter: null,
  };
}

function normalizeDeadJob(row: HonkerDeadRow): QueueJob {
  return {
    id: String(row.id),
    name: row.queue,
    data: parsePayload(row.payload),
    state: "failed",
    priority: row.priority ?? 0,
    retrylimit: row.max_attempts ?? 0,
    retrycount: Math.max(0, (row.attempts ?? 0) - 1),
    retrydelay: 0,
    retrybackoff: false,
    startafter: toIso(row.run_at),
    startedon: null,
    singletonkey: null,
    singletonon: null,
    expirein: "",
    createdon: toIso(row.created_at),
    completedon: toIso(row.died_at),
    keepuntil: "",
    output: null,
    deadletter: row.last_error ?? null,
  };
}

function rows<T>(res: Array<Record<string, unknown>>): T[] {
  return res as unknown as T[];
}

export class HonkerAdapter implements JobQueueAdapter {
  private db: HonkerDb;
  /** Active claim wakers per queue, for clean shutdown. */
  private activeWakers: ClaimWaker[] = [];
  private abort: AbortController | null = null;
  /** Aborts the scheduler run loop started in start(). */
  private schedulerAbort: AbortController | null = null;

  constructor() {
    // honker manages its own connection to the SQLite file (separate from
    // Prisma's better-sqlite3 handle). Both open the same file; SQLite's
    // locking handles concurrent access from one process.
    const filePath = resolveSqlitePath(env.DATABASE_URL ?? "file:./data/dev.db");
    this.db = openHonker(filePath, { watcherPollIntervalMs: 50 });
  }

  async start(): Promise<void> {
    // honker bootstraps its schema lazily on first queue/scheduler use.
    //
    // The scheduler loop is NOT auto-started: without an explicit run(),
    // rows registered via scheduler().add() sit in _honker_scheduler_tasks
    // with next_fire_at in the past and never enqueue. pg-boss runs its
    // equivalent loop inside boss.start(), so we mirror that here: spawn
    // scheduler.run() and keep a reference for graceful shutdown. The run
    // loop resolves when the AbortSignal fires.
    this.schedulerAbort = new AbortController();
    void this.db
      .scheduler()
      .run(`honker-scheduler-${process.pid}`, this.schedulerAbort.signal)
      .catch((err: unknown) => {
        // Only a real error if we didn't initiate the shutdown.
        if (!this.schedulerAbort?.signal.aborted) {
          logger.error({ err }, "honker scheduler loop exited unexpectedly");
        }
      });
    logger.info("honker job queue initialized (SQLite)");
  }

  async stop(): Promise<void> {
    this.abort?.abort();
    this.schedulerAbort?.abort();
    // Give the scheduler loop a beat to observe the signal before closing
    // the DB handle out from under it.
    if (this.schedulerAbort) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    for (const w of this.activeWakers) {
      try {
        w.close();
      } catch {
        /* ignore */
      }
    }
    this.activeWakers = [];
    try {
      this.db.close();
    } catch {
      /* ignore */
    }
  }

  async send(name: string, data: unknown, options?: SendJobOptions): Promise<string> {
    const merged = { ...defaultJobOptions, ...options };
    const queue = this.db.queue(name, {
      visibilityTimeoutS: VISIBILITY_TIMEOUT_S,
      maxAttempts: merged.retryLimit ?? 3,
    });
    const id = queue.enqueue(data as JsonValue, {
      priority: merged.priority,
      delay: merged.delaySeconds,
      expires: merged.expireInSeconds,
    });
    return String(id);
  }

  /**
   * Schedule name for a job name / key pair.
   *
   * honker schedules are named independently of the target queue, and the
   * schedule name must be unique. Without a `key` the schedule name IS the
   * job name (back-compat); with a `key` it's `<name>:<key>`, which allows
   * multiple schedules (e.g. different times of day) for the same queue —
   * mirroring pg-boss's singleton-key schedules.
   */
  private static scheduleName(name: string, key?: string): string {
    return key ? `${name}:${key}` : name;
  }

  async schedule(
    name: string,
    data: unknown,
    cron: string,
    options?: ScheduleJobOptions,
  ): Promise<void> {
    // The target queue is the job name; `cron` may be a 5-field cron,
    // 6-field cron, or `@every <duration>`.
    this.db.scheduler().add({
      name: HonkerAdapter.scheduleName(name, options?.key),
      queue: name,
      schedule: cron,
      payload: data as JsonValue,
      maxAttempts: 3,
    });
  }

  async unschedule(name: string, key?: string): Promise<void> {
    this.db.scheduler().remove(HonkerAdapter.scheduleName(name, key));
  }

  async getSchedules() {
    const list = this.db.scheduler().list() as unknown as HonkerScheduleRow[];
    return list.map((r) => ({
      // Undo the composite-name mapping: `job:key` → job name + key, plain
      // names pass through untouched.
      name: r.name.includes(":") ? (r.name.split(":")[0] as string) : r.name,
      cron: r.cron_expr,
      timezone: undefined,
      data: parsePayload(r.payload),
      key: r.name.includes(":") ? (r.name.split(":")[1] as string) : r.name,
    }));
  }

  async createQueue(_name: string): Promise<void> {
    // honker creates queues implicitly on enqueue. Nothing to do.
  }

  async work(
    name: string,
    options: WorkOptions,
    handler: (jobs: JobContext[]) => Promise<void>,
  ): Promise<void> {
    const queue = this.db.queue(name, {
      visibilityTimeoutS: VISIBILITY_TIMEOUT_S,
      maxAttempts: 3,
    });
    const workerId = `${name}-${process.pid}`;
    // Use claimWaker so we can close() it cleanly on shutdown. The waker's
    // next() resolves with a Job on DB updates / due deadlines, or null when
    // aborted/closed.
    this.abort = this.abort ?? new AbortController();
    const waker = queue.claimWaker({ idlePollS: options.pollingIntervalSeconds ?? 5 });
    this.activeWakers.push(waker);

    void (async () => {
      while (!this.abort?.signal.aborted) {
        let job;
        try {
          job = await waker.next(workerId, { signal: this.abort!.signal });
        } catch {
          break; // aborted
        }
        if (!job) break;
        const batch: JobContext[] = [{ id: String(job.id), name, data: job.payload }];
        // Without this, a handler running past the lease is claimed and run
        // again, and its completion UPDATE below matches nothing.
        const heartbeat = setInterval(() => {
          try {
            job.heartbeat(VISIBILITY_TIMEOUT_S);
          } catch {
            /* DB closing during shutdown; the claim simply lapses */
          }
        }, HEARTBEAT_INTERVAL_MS);
        try {
          await handler(batch);
          // Mark the job as 'done' in-place instead of calling job.ack().
          // honker's ack() DELETEs the row, which would make completed jobs
          // invisible to the dashboard — pg-boss keeps them with state=
          // 'completed'. Storing the completion timestamp in run_at (no longer
          // needed once the job is done) lets normalizeHonkerJob report an
          // accurate completedon. The worker_id + claim guard prevents races
          // where the claim already expired and another worker owns the job.
          this.db.query(
            "UPDATE _honker_live SET state = 'done', worker_id = NULL, claim_expires_at = NULL, run_at = unixepoch() WHERE id = ? AND worker_id = ? AND claim_expires_at >= unixepoch()",
            [job.id, workerId],
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          // retry() requeues with a delay; returns false once attempts are
          // exhausted, in which case fail() dead-letters the job.
          const retried = job.retry(options.pollingIntervalSeconds ?? 5, msg);
          if (!retried) {
            try {
              job.fail(msg);
            } catch {
              /* already dead-lettered */
            }
          }
        } finally {
          clearInterval(heartbeat);
        }
      }
    })();
  }

  async offWork(_name: string): Promise<void> {
    // honker has no per-queue offWork. Claim wakers are closed en masse by
    // stop() during shutdown; mid-run per-queue stop isn't supported.
  }

  // --- Dashboard queries (direct SQL reads against honker's tables) ---

  async getJobById(queueName: string, jobId: string): Promise<QueueJob | null> {
    const live = rows<HonkerJobRow>(
      this.db.query("SELECT * FROM _honker_live WHERE id = ? AND queue = ?", [
        Number(jobId),
        queueName,
      ]),
    );
    if (live[0]) return normalizeHonkerJob(live[0]);
    const dead = rows<HonkerDeadRow>(
      this.db.query("SELECT * FROM _honker_dead WHERE id = ? AND queue = ?", [
        Number(jobId),
        queueName,
      ]),
    );
    return dead[0] ? normalizeDeadJob(dead[0]) : null;
  }

  async getQueueStats(): Promise<Record<string, number>> {
    const live = rows<{ state: string; count: number }>(
      this.db.query("SELECT state, COUNT(*) as count FROM _honker_live GROUP BY state"),
    );
    const deadCount = rows<{ count: number }>(
      this.db.query("SELECT COUNT(*) as count FROM _honker_dead"),
    );
    const stats: Record<string, number> = {};
    for (const s of VALID_JOB_STATES) stats[s] = 0;
    for (const row of live) stats[mapState(row.state)] = Number(row.count);
    stats["failed"] += Number(deadCount[0]?.count ?? 0);
    return stats;
  }

  async getAvailableQueues(): Promise<string[]> {
    const r = rows<{ queue: string }>(this.db.query("SELECT DISTINCT queue FROM _honker_live"));
    // Single pass: skip internal honker queues (prefixed "_").
    const queues: string[] = [];
    for (const x of r) {
      if (!x.queue.startsWith("_")) queues.push(x.queue);
    }
    return queues;
  }

  async fetchJobs(queueName: string, limit: number): Promise<QueueJob[]> {
    const r = rows<HonkerJobRow>(
      this.db.query("SELECT * FROM _honker_live WHERE queue = ? ORDER BY id DESC LIMIT ?", [
        queueName,
        limit,
      ]),
    );
    return r.map(normalizeHonkerJob);
  }

  async getFailedJobs(limit: number): Promise<QueueJob[]> {
    const r = rows<HonkerDeadRow>(
      this.db.query("SELECT * FROM _honker_dead ORDER BY died_at DESC LIMIT ?", [limit]),
    );
    return r.map(normalizeDeadJob);
  }

  async getJobsByState(
    state: string,
    limit: number,
    offset: number,
  ): Promise<{ jobs: QueueJob[]; total: number }> {
    if (!isValidJobState(state)) return { jobs: [], total: 0 };
    if (state === "failed") {
      const total =
        rows<{ count: number }>(this.db.query("SELECT COUNT(*) as count FROM _honker_dead"))[0]
          ?.count ?? 0;
      const dead = rows<HonkerDeadRow>(
        this.db.query("SELECT * FROM _honker_dead ORDER BY died_at DESC LIMIT ? OFFSET ?", [
          limit,
          offset,
        ]),
      );
      return { jobs: dead.map(normalizeDeadJob), total: Number(total) };
    }
    const honkerState = toHonkerState(state);
    const total =
      rows<{ count: number }>(
        this.db.query("SELECT COUNT(*) as count FROM _honker_live WHERE state = ?", [honkerState]),
      )[0]?.count ?? 0;
    const r = rows<HonkerJobRow>(
      this.db.query(
        "SELECT * FROM _honker_live WHERE state = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
        [honkerState, limit, offset],
      ),
    );
    return { jobs: r.map(normalizeHonkerJob), total: Number(total) };
  }

  async getJobs(options: GetJobsOptions): Promise<{ jobs: QueueJob[]; total: number }> {
    const { state, name, limit = 50, offset = 0, startDate, endDate } = options;
    if (state === "failed") {
      const deadTotal =
        rows<{ count: number }>(
          this.db.query(
            name
              ? "SELECT COUNT(*) as count FROM _honker_dead WHERE queue = ?"
              : "SELECT COUNT(*) as count FROM _honker_dead",
            name ? [name] : [],
          ),
        )[0]?.count ?? 0;
      const dead = rows<HonkerDeadRow>(
        this.db.query(
          name
            ? "SELECT * FROM _honker_dead WHERE queue = ? ORDER BY died_at DESC LIMIT ? OFFSET ?"
            : "SELECT * FROM _honker_dead ORDER BY died_at DESC LIMIT ? OFFSET ?",
          name ? [name, limit, offset] : [limit, offset],
        ),
      );
      return { jobs: dead.map(normalizeDeadJob), total: Number(deadTotal) };
    }
    const where: string[] = [];
    const params: JsonValue[] = [];
    if (state) {
      const honkerState = toHonkerState(state);
      where.push("state = ?");
      params.push(honkerState);
    }
    if (name) {
      where.push("queue = ?");
      params.push(name);
    }
    if (startDate) {
      where.push("created_at >= ?");
      params.push(Math.floor(new Date(startDate).getTime() / 1000));
    }
    if (endDate) {
      where.push("created_at <= ?");
      params.push(Math.floor(new Date(endDate).getTime() / 1000));
    }
    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total =
      rows<{ count: number }>(
        this.db.query(`SELECT COUNT(*) as count FROM _honker_live ${whereClause}`, params),
      )[0]?.count ?? 0;
    const r = rows<HonkerJobRow>(
      this.db.query(
        `SELECT * FROM _honker_live ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      ),
    );
    return { jobs: r.map(normalizeHonkerJob), total: Number(total) };
  }

  async purgeJobsByState(state: string): Promise<number> {
    if (!isValidJobState(state)) return 0;
    if (state === "failed") {
      const before =
        rows<{ count: number }>(this.db.query("SELECT COUNT(*) as count FROM _honker_dead"))[0]
          ?.count ?? 0;
      this.db.query("DELETE FROM _honker_dead");
      return Number(before);
    }
    const honkerState = toHonkerState(state);
    const before =
      rows<{ count: number }>(
        this.db.query("SELECT COUNT(*) as count FROM _honker_live WHERE state = ?", [honkerState]),
      )[0]?.count ?? 0;
    this.db.query("DELETE FROM _honker_live WHERE state = ?", [honkerState]);
    return Number(before);
  }

  async deleteJob(queueName: string, jobId: string): Promise<boolean> {
    this.db.query("DELETE FROM _honker_live WHERE id = ? AND queue = ?", [
      Number(jobId),
      queueName,
    ]);
    this.db.query("DELETE FROM _honker_dead WHERE id = ? AND queue = ?", [
      Number(jobId),
      queueName,
    ]);
    return true;
  }

  async retryJob(queueName: string, jobId: string): Promise<boolean> {
    // Re-enqueue the payload as a fresh job and drop the dead row. This mirrors
    // pg-boss "retry" semantics (a new runnable job) rather than resuming the
    // original row.
    const dead = rows<HonkerDeadRow>(
      this.db.query("SELECT * FROM _honker_dead WHERE id = ? AND queue = ?", [
        Number(jobId),
        queueName,
      ]),
    );
    if (dead[0]) {
      this.db.queue(queueName).enqueue(parsePayload(dead[0].payload) as JsonValue);
      this.db.query("DELETE FROM _honker_dead WHERE id = ?", [Number(jobId)]);
      return true;
    }
    // For live jobs, bump run_at back to now so the worker reclaims.
    this.db.query(
      "UPDATE _honker_live SET run_at = ?, state = 'pending' WHERE id = ? AND queue = ?",
      [Math.floor(Date.now() / 1000), Number(jobId), queueName],
    );
    return true;
  }

  async cancelJob(queueName: string, jobId: string): Promise<boolean> {
    this.db.query("UPDATE _honker_live SET state = 'done' WHERE id = ? AND queue = ?", [
      Number(jobId),
      queueName,
    ]);
    return true;
  }

  async resumeJob(queueName: string, jobId: string): Promise<boolean> {
    this.db.query(
      "UPDATE _honker_live SET state = 'pending', run_at = ? WHERE id = ? AND queue = ?",
      [Math.floor(Date.now() / 1000), Number(jobId), queueName],
    );
    return true;
  }
}
