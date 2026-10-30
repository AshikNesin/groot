---
"@groot/jobs": major
---

A job is identified by its id. `queueName` (a pg-boss leftover) is gone: the id is already a uuid primary key, so routes and the queue functions take it alone.

- **Routes**: `GET|DELETE /api/v1/jobs/:jobId`, `POST /:jobId/retry|cancel|resume|rerun`, `GET /:jobId/logs` (were `/:queueName/:jobId/…`). `POST /bulk-rerun` takes `{ jobIds: string[] }` and answers `[{ jobId, success, newJobId?, error? }]`. `POST /:jobId/rerun` answers `{ newJobId }` (no more `queueName`).
- **Queue functions**: `retryJob`, `cancelJob`, `resumeJob`, `rerunJob`, `deleteJob` now take a `jobId: string` in place of `{ queueName, jobId }`; `rerunJobs(ids: string[])` in place of `RerunJobOptions[]`; `getJobById(jobId)`. The `RerunJobOptions` type is removed; `BulkRerunResult` is keyed by `jobId`.
- **`jobsApi`**: every job method takes `jobId` alone; `rerunJobs(jobIds: string[])`.
- **Reserved job names are gone**: no route uses a name as a path segment any more, so names like `stats` or `schedule` are fine. `@groot/jobs/server/constants` and `isReservedQueueName`/`RESERVED_QUEUE_NAMES` are removed; `registerJobHandler` no longer rejects them.
- **Dashboard**: the detail page lives at `/jobs/:jobId` (was `/jobs/:queueName/:jobId`), and row selection is a `Set` of job ids owned by `JobsTable` (no more JSON-stringified keys built in three places). `useJobs()` no longer returns `selectedJobs`, `toggleJobSelection`, `toggleSelectAll` or `clearSelection`; `JobsTable` no longer takes them. `JobsTable` renders one accessible table for all screen sizes: each row is a `row` named `Job <name> (<short id>)` with a `Select job …` checkbox, an `Actions for job …` menu and a `View details for job …` link. The shared `JOBS_PAGE_SIZE` lives in `@groot/jobs/client/constants` (`useJobs`'s unread `pageSize` is removed).
