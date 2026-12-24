# Background jobs

The `jobs` table is the queue. There is no broker and no adapter: a job's
`enqueue()` inserts a row, `runTick()` claims due rows with a single
`UPDATE … RETURNING` and runs them in-process. On Node a poller calls
`runTick()` every few seconds; on Cloudflare Workers a cron trigger calls it
once a minute; and any write that leaves a job `created` and due (`enqueue()`,
a retry, a resume...) kicks off an inline tick so it runs right after the
response.

Everything lives in `@groot/jobs`: `@groot/jobs/lifecycle` (the state machine),
`@groot/jobs/server` (`defineJob`, queue, transitions, tick, worker, routes,
logger, schema) and `@groot/jobs/client` (the dashboard). Job definitions are
app-owned (`apps/web/src/server/api/<feature>/<feature>.jobs.ts`).

## Tables (`packages/jobs/src/server/schema.ts`)

| Table           | Row                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs`          | `id` (uuid), `name`, `data` (JSON), `state`, `priority`, `retryLimit`, `retryCount`, `retryDelay` (s), `runAt`, `startedAt`, `completedAt`, `createdAt`, `output` (JSON), `error`, `singletonKey` |
| `job_schedules` | one per job name (`name` is the primary key): `cron`, `data`, `timezone`, `lastRunAt`                                                                                                             |
| `job_logs`      | `jobId`, `jobName`, `level`, `message`, `data`, `timestamp` (info and above)                                                                                                                      |

States: `created` → `active` → `completed` | `failed` | `cancelled`.

## Lifecycle (`@groot/jobs/lifecycle`)

One runtime-neutral module holds the state machine; the queue and the
dashboard both import it, so the buttons a page shows and the requests the
server accepts cannot drift apart.

| Action   | Allowed from          | Does                                   |
| -------- | --------------------- | -------------------------------------- |
| `retry`  | `failed`, `cancelled` | back to `created`, error cleared       |
| `rerun`  | `completed`, `failed` | queue a fresh copy; the original stays |
| `resume` | `cancelled`           | back to `created`                      |
| `cancel` | `created`, `active`   | to `cancelled`                         |
| `delete` | any state             | remove the row                         |

`JOB_STATES`, `isValidJobState`, `isTerminalJobState`, `JOB_ACTIONS`,
`canApplyJobAction(action, state)` and `allowedJobActions(state)` are exported
from `@groot/jobs/lifecycle` (and re-exported by `@groot/jobs/server`).

Each state change is one compare-and-set `UPDATE … WHERE id = ? AND state IN
(<allowed>) RETURNING`. A cancel that arrives after the tick completed the job
changes nothing and answers `400` (`JOB_ACTION_NOT_ALLOWED`); an unknown job
answers `404` (`JOB_NOT_FOUND`). The tick guards its own writes the same way
(`WHERE state = 'active' AND started_at = <the claim's>`), so a job cancelled
mid-run stays cancelled (the handler itself is not interrupted), and a run that
outlived its timeout cannot overwrite the attempt that replaced it.

Every move back to `created` (a retry, a resume, a backed-off failure)
clears `startedAt` and `completedAt`, so a queued job never shows a start or
finish time. Every job delete (an operator's, a purge, housekeeping) goes
through `deleteJobsWhere`, which removes the job's logs with it.

`retry` and `resume` keep `retryCount`, so a job that used up its retries gets
one more attempt, not a fresh set. `rerun` queues a new job with the same
name, data, priority and retry settings and a `retryCount` of 0.

## Transitions (`packages/jobs/src/server/transitions.ts`)

Every write to a job row goes through one module, so the rules above live in
one place:

- `enqueue(spec)` is the only insert into `jobs`: a definition's `enqueue()`,
  schedule fires and `rerun` all use it, with the same defaults
  (`defaultJobOptions()`).
- `apply(job | jobId, event)` runs one event as one compare-and-set
  `UPDATE … RETURNING`. Operator events are the lifecycle actions (`retry`,
  `rerun`, `resume`, `cancel`, `delete`) and throw the `404` / `400` above.
  Tick events (`succeed`, `fail`, `reject`, `timeout`) return the updated row,
  or `null` when the job moved on meanwhile.
- `claim(names, limit)` moves due jobs to `active` for the tick.

It also owns the **retry policy**, the same for a handler that throws and for
a job that timed out while `active`: while `retryCount < retryLimit` the job
goes back to `created` with `runAt = now + retryDelay × 2^retryCount` seconds
(capped at 24 h) and `retryCount + 1`, otherwise it is `failed`. Either way an
error line goes to `job_logs` ("Job <name> failed" or "Job <name> timed out")
before the state changes, and the writer that wins the compare-and-set calls
`reportError()`, so a failure that loses to a cancel, a delete or another
process is logged but not reported twice. A payload the schema refuses
(`reject`) skips the retry policy: the job is `failed` at once, because a retry
would read the same row.

Whenever an event lands a job in `created` with `runAt ≤ now`, the module
nudges the [inline tick](#who-calls-the-tick). Use the queue functions, or
`jobRunner.transitions` for the instance wired to the runner; the module's
`getJobById`, `jobNotFound` and `assertJobName` are what the queue and routes
use.

## Defining a job

`defineJob(name, schema, handler)` holds everything about one job: its name, the
Zod schema of its payload, and the handler. Copy
[`todo.jobs.ts`](../../apps/web/src/server/api/todo/todo.jobs.ts), which defines
two.

The schema describes an object. The queue parses a payload with it twice, when
the job is queued and again when the worker reads the row, and a missing payload
is parsed as `{}`. The handler gets the parsed value, with defaults filled in,
as `job.data`. The row holds JSON, so take a date as an ISO string
(`z.iso.datetime()`): `enqueue()` refuses a `Date`. Use `z.strictObject()` to
refuse misspelt fields too.

The handler is an async function of a `JobContext<T>`:
`{ id, name, data, attempt, logger }` (`attempt` is 1 for the first run, 2 for
the first retry). Whatever JSON-serialisable value it returns is stored as
`job.output`.

### Registering

List the definition in the `jobs` of its feature, as
[`todo.feature.ts`](../../apps/web/src/server/api/todo/todo.feature.ts) does.
`startWebApp()` (`apps/web/src/server/app.ts`), the one boot sequence both
entries run, passes the jobs of every feature to `registerJobs()`. Any non-empty
name works (routes address a job by its id, never its name), and two jobs cannot
share one.

A definition that is not in the list fails:

- `registerJobs()` throws when the app imports a definition it was not given, so
  the server does not start and no server test runs.
- `tests/server/jobs/registration.test.ts` finds a definition in a file the app
  never imports. It loads each `.ts` file under `apps/web/src` and
  `packages/*/src` that mentions `defineJob`, and fails on a job the app does
  not register. Keep definitions in those folders.

### Changing a payload

Rows queued by the previous release are parsed with the new schema. One that no
longer parses is `failed` on its first run, without retries, and its error names
the field: `Invalid payload for job "digest". data.userId: Invalid input:
expected number, received undefined`. The handler never sees it. Retry, resume
and rerun refuse such a job too (`400`, `JOB_PAYLOAD_INVALID`).

A saved schedule keeps its stored payload. When the new schema refuses that
payload, every fire queues a job that fails, until you call `schedule()` again
with a valid one.

To keep queued rows and saved schedules valid, add a field with `.optional()` or
`.default()`. That covers a row without the field. The schema still refuses a
row that holds `null` or a string such as `"30"` for a number, one outside a new
limit, and, under `z.strictObject()`, one with an extra field.

### Queueing from a process that runs no jobs

A process that never calls `registerJobs()` can still import a definition and
call `enqueue()`. The payload is checked, the row is inserted, and the process
that registers the job runs it. Importing a definition loads what its file
imports, so load a heavy dependency inside the handler with `await import()`.

## Queueing and managing

```ts
await sendDigest.enqueue({ userId: 1 });
await sendDigest.enqueue(
  { userId: 1 },
  {
    delaySeconds: 60, // or runAt: new Date(...)
    priority: 5, // higher runs first
    retryLimit: 5, // default config.jobs.retryLimit
    retryDelaySeconds: 30, // base delay, doubles per attempt; default config.jobs.retryDelaySeconds
    singletonKey: "user:1", // at most one created/active job per name + key; returns the existing id
  },
);
await todoCleanup.schedule({ daysToKeep: 30 }, "0 3 * * *", { timezone: "Asia/Kolkata" });
```

`sendDigest` and `todoCleanup` are definitions. A wrong payload is a type error,
and a `400` (`JOB_PAYLOAD_INVALID`) at run time.

| Function                                                                                                                 | Does                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `definition.enqueue(data, options?)` → id                                                                                | Insert a `created` row; triggers an [inline tick](#who-calls-the-tick) when it is due                                          |
| `definition.schedule(data, cron, { timezone? })`                                                                         | Create or replace the job's one schedule; replacing keeps `lastRunAt`. A bad cron is a `400` (`JOB_SCHEDULE_VALIDATION_ERROR`) |
| `cancelScheduledJob(name)`                                                                                               | Delete a schedule; `404` when there is none                                                                                    |
| `retryJob(id)`, `cancelJob(id)`, `resumeJob(id)`, `rerunJob(id)` → new id, `deleteJob(id)`, `rerunJobs(ids)`             | The [lifecycle](#lifecycle-grootjobslifecycle) actions                                                                         |
| `getJobs`, `getJobById(id)`, `getQueueStats`, `getAvailableQueues`, `getScheduledJobs`, `getJobLogs`, `purgeJobsByState` | Queries (`queries.ts`)                                                                                                         |

A process that runs jobs refuses to queue, retry, resume or rerun a job whose
name it does not register (`400`, `JOB_NOT_REGISTERED`), because the row would
wait forever. A row that is already `created` under such a name stays there:
cancel it, or purge the state. Delete the schedule of a job you remove, because
its fires keep queueing rows.

`addJob(name, data)`, `scheduleJob(name, data, cron)` and
`registerJobHandler(name, handler)` are the older API by name. They are
deprecated and unchanged: they check neither the name nor the payload. The
worker still parses a payload that `addJob()` queued for a defined job. Lint R13
refuses the three outside `packages/jobs`.

Cron expressions are evaluated by croner. Without a `timezone` they use the
process's local time zone: UTC on Workers, the host's `TZ` on Node. Pass
`timezone` when the schedule must not depend on the host.

## The tick (`packages/jobs/src/server/tick.ts`)

`JobRunner` owns all runner state: the defined and registered jobs, the
in-flight tick and its re-run request, the Node poll timer, and the transitions
wired to nudge it. `jobRunner` is the process-wide instance; `runTick()`,
`tickInFlight()`, `registerJobs()`, `startWorkers()` and `stopWorkers()` are
functions over it. `jobRunner.reset()` gives a test of the queue itself fresh
state (no jobs, no poller, no pending re-run, no housekeeping schedule). A test
of an app's job leaves the app's registration in place.

One `runTick()` pass:

1. **Schedules** — for each row in `job_schedules`, compute the next fire after
   `lastRunAt ?? createdAt`; if it is due, compare-and-set `lastRunAt` to now
   and enqueue a job (with the default retry settings). Two concurrent ticks can
   never enqueue the same fire, and fires missed while nothing was ticking
   collapse into one job.
2. **Recover** — each `active` job whose `startedAt` is older than
   `config.jobs.activeTimeoutSeconds` gets a `timeout` event: the
   [retry policy](#transitions-packagesjobssrcservertransitionsts), with its
   backoff, log line and report, as if its handler had thrown.
3. **Claim** — up to `config.jobs.batchSize` `created` jobs with
   `runAt ≤ now` and a registered name, ordered by priority desc, `runAt`,
   `createdAt`, moved to `active` in one `UPDATE … WHERE id IN (subquery) RETURNING`.
4. **Run** each claimed job sequentially. The payload is parsed with the job's
   schema first: one it refuses → `failed`, without retries and without calling
   the handler. Success → `completed` with `output`.
   A throw → the retry policy: `created` again after a backoff while retries
   remain, otherwise `failed` with the error message.
5. **Housekeeping**, at most every 10 minutes across every process and
   isolate: delete `completed` and `cancelled` jobs whose `completedAt` is
   older than `config.jobs.keepCompletedDays`, their logs, and expired kv
   entries. Failed jobs stay until you purge them. The last run time is a kv
   row (`jobs:housekeeping:lastRunAt`) claimed with one compare-and-set upsert,
   because a fresh Workers isolate has no memory of the last run. Every
   statement uses an index (`jobs_state_completed_at_idx`, `job_logs_job_id_idx`,
   `kv_expires_at_idx`), so on D1 the rows read follow what is deleted, not
   table size.

Only one tick runs at a time per process; a `runTick()` call during a tick
returns the running one and schedules one more pass after it (without
schedules or housekeeping). `tickInFlight()` waits for both.

## Who calls the tick

| Runtime | Driver                                                                                                                                                                                                                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node    | `startWorkers()` in `entry.node.ts` when `config.jobs.enabled`: one tick immediately, then every `config.jobs.pollIntervalSeconds`; `stopWorkers()` on shutdown waits for the in-flight tick. With no jobs registered it logs an error and does not poll                                                                                                |
| Workers | the `scheduled` handler (cron `* * * * *` in `wrangler.jsonc`) → `ctx.waitUntil(runTick())`. It does not read `config.jobs.enabled`; remove the trigger to stop it                                                                                                                                                                                      |
| Both    | every transition that lands a job in `created`, due, with its name registered (`enqueue()`, `retryJob()`, `resumeJob()`, `rerunJob()`, a schedule fire, a zero-delay retry) runs an inline tick, with schedules and housekeeping skipped, when `config.jobs.enabled` and `config.jobs.runInline` are true; on Workers through the request's `waitUntil` |
| Tests   | jobs are disabled, so nothing ticks on its own; call `await runTick()` yourself                                                                                                                                                                                                                                                                         |

Every `config.jobs` key and its default is listed in
[Config](../reference/config.md#settings); override them in
`apps/web/src/server/config.ts`.

## Logs

`job.logger` writes to the normal log stream and persists `info` and above to
`job_logs`, which the dashboard shows per job. Rows are written whatever the
console log level is, so a `silent` logger in tests still leaves a trail.
`createJobLogger({ jobId, jobName })` builds one outside a handler;
`flushJobLogs()` waits for pending writes (the tick does this before marking a
job done).

Logs are deleted with their job: by `deleteJob()`, by a purge, and by
housekeeping, all through `deleteJobLogs(ids)`. A job deleted while its
handler is still running loses the rows written after the delete when the
tick finishes it.

## HTTP API (`/api/v1/jobs`, admin session)

**Every route is admin-only.** The API creates any registered job, replaces
schedules and purges the queue, so it answers `403` to a session whose account
is not an admin (`requireAdmin`). The first account is an admin; the dashboard is hidden from, and closed to, everyone else.

| Method | Path                                    | Body / query                                        | Returns                                                         |
| ------ | --------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| POST   | `/`                                     | `{ jobName, data?, options? }`                      | `201` `{ jobId, jobName, data }`                                |
| POST   | `/schedule`                             | `{ jobName, cron, data?, options?: { timezone } }`  | `201` the schedule (creates or replaces; this is also the edit) |
| GET    | `/schedule`                             |                                                     | schedules, by name                                              |
| DELETE | `/schedule/:jobName`                    |                                                     | `200` `{ success: true }`, `404` if none                        |
| GET    | `/stats`                                |                                                     | a count for every state                                         |
| GET    | `/available`                            |                                                     | `{ jobs: string[] }` (names seen + registered)                  |
| DELETE | `/state/:state`                         |                                                     | `{ count }` purged, with their logs                             |
| GET    | `/`                                     | `?state&name&search&startDate&endDate&limit&offset` | `{ jobs, total }`, newest first; `limit` 1–500, default 50      |
| GET    | `/:jobId`                               |                                                     | the job                                                         |
| GET    | `/:jobId/logs`                          | `?afterId`                                          | log rows with an id above `afterId`                             |
| DELETE | `/:jobId`                               |                                                     | `200` `{ success: true }`                                       |
| POST   | `/:jobId/retry` · `/cancel` · `/resume` |                                                     | `200` `{ success: true }`                                       |
| POST   | `/:jobId/rerun`                         |                                                     | `{ newJobId }`                                                  |
| POST   | `/bulk-rerun`                           | `{ jobIds: string[] }`                              | `[{ jobId, success, newJobId?, error? }]`                       |

`search` on `GET /` matches a substring of the job's name or id,
case-insensitively, and `total` counts every match. `:jobId` is the job's
uuid. `POST /` and `POST /schedule` answer `400` for a name nobody registered
(`JOB_NOT_REGISTERED`; the message lists the registered names) and for `data` the
job's schema refuses (`JOB_PAYLOAD_INVALID`; `details` names each field, as in
`data.daysToKeep`). A process that serves this API registers the jobs even when
`config.jobs.enabled` is false and another process runs them. `options` on
`POST /` takes the `enqueue()` options except `runAt`, each
with an upper bound: `retryLimit` at most 100, `retryDelaySeconds` and
`delaySeconds` at most a year, `priority` within ±1,000,000. One `POST
/bulk-rerun` names at most 500 jobs. (`enqueue()` has no such bounds: it is
application code.) An unknown state is a
`400`, an unknown job a `404` (`JOB_NOT_FOUND`), an action the job's state does
not allow a `400`, and a non-admin session a `403`. curl examples are in
[API requests](../reference/api-requests.md#jobs-admin-session).

`jobsContract` in `@groot/jobs/server/wire-types` declares these endpoints, with
their request schemas and the response types (`Job`, `JobSchedule`, `JobLog`,
`JobStats`, `BulkRerunResult`; every timestamp is an ISO string). `jobsFeature`
answers it and `jobsApi` calls it ([the contract](./todos.md#the-contract)).
A row is sent whatever its columns hold, so one queued before its job had a
schema still lists, and a `retryLimit` of `Infinity` (retry forever) is `null`. A new column fails the typecheck until its schema
there names it.

## Dashboard

`@groot/jobs/client` exports the `Jobs` and `JobDetail` pages and `jobsApi`
(plain arguments over `contractClient(jobsContract)`).
`apps/web/src/client/App.tsx` mounts `Jobs` at `/jobs` and `JobDetail` at
`/jobs/:jobId`. The hooks and components behind them are separate subpaths
(`@groot/jobs/client/useJobActions`, `@groot/jobs/client/queries`,
`@groot/jobs/client/components/…`).

- The table's row menu and the detail page's buttons both render
  `allowedJobActions(job.state)` and run them through `useJobActions()`, which
  owns the toasts, the confirmations (delete, bulk re-run, purge) and the query
  invalidation, all through the shell's `useAction`
  (`@groot/shell/lib/feedback`), so a failure reads the server's message, an
  offline sentence or the action's fallback, never a bare status line.
- `useJobsFilter()` (`@groot/jobs/client/useJobsFilter`) owns the list's URL
  params (`?state&queue&search&datePreset&page`). Change them through its
  intent setters (`setState`, `setQueue`, `setSearch`, `setPreset`, `clear`),
  each of which goes back to the first page, or `goToPage`. `listParams()`
  maps the filter to the list endpoint's params; the date preset is stored by
  name and resolved to dates when the query runs, so a shared
  `?datePreset=today` link means the day it is opened. `JobsStats` and
  `JobsFilters` take the `filter`; `JobsTable` takes `state`, `page` and
  `onPage`.
- `useJobs()` holds only the list: the filter and the page of jobs it selects,
  as a `PageQuery`. Search, the date range and pagination run on the server, so
  the total counts every match. `JobsTable` owns the row selection (a `Set` of
  job ids); `Jobs` remounts it on the filter's `filterKey`, which changes with
  the filter and the page and so clears the selection. Each row is a `row` named
  `Job <name> (<short id>)` with "Select job …", "Actions for job …" and "View
  details for job …" controls; the client and e2e tests find rows by these
  names.
- Every dashboard query key starts with `["jobs"]` (`jobsKeys` in
  `@groot/jobs/client/queries`, which also has `useJobStats()`,
  `useAvailableJobs()` and `useScheduledJobs()`). Each query hook returns a
  `PageQuery`, shown with [`QueryView`](./client.md#data-fetching). `JobsStats`,
  `ScheduledJobsPanel` and the job-type pickers load their own data, so each
  shows its own failure.
- `AddJobDialog` and `ScheduleJobDialog` own their drafts, submit through
  `useAction`, and refresh the queries they affect; a payload that is not JSON
  is refused by `parseJobData` (`@groot/jobs/client/utils`) with a sentence,
  not a raw `SyntaxError`; both edit the payload in `JobDataEditor`
  (CodeMirror). `ScheduleJobDialog` creates a schedule, or edits one when given
  `schedule` (the name is fixed, the timezone is kept, and it saves through
  `POST /schedule`).
- The detail page fetches the job and its logs on load and polls both every
  2 s while the job is `created` or `active`; polling stops once it finishes.

The todo feature's `todo-cleanup` and `todo-summary` are the reference
jobs; see [Todos](./todos.md#background-jobs).

## Good practice

- Keep handlers idempotent: a crashed process re-runs them after the active timeout.
- Keep them short. On Workers a job shares the CPU budget of the request or
  cron run that ticks it; see the
  [free-plan limits](../guides/deploy-cloudflare.md#free-plan-limits-that-shaped-the-design).
- Use `singletonKey` to collapse duplicate work while a job is pending.
- Return small outputs; put large results somewhere else and return a reference.
