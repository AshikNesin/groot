---
"@groot/jobs": major
---

Jobs dead-code removal.

- **Removed routes**: `GET /api/v1/jobs/status/failed` and `GET /api/v1/jobs/state/:state`. Both duplicated the list endpoint: use `GET /api/v1/jobs?state=failed` (and `limit`/`offset`). `DELETE /api/v1/jobs/state/:state` (purge) stays.
- **Removed server exports**: `getFailedJobs`, `getJobsByState`, `jobConfig` (read `config.jobs` from `@groot/core/config`), `workersRunning` (`startWorkers`/`stopWorkers` are the lifecycle), and the inferred `CreateJobDTO`/`ScheduleJobDTO` types (the `createJobSchema`/`scheduleJobSchema` validators stay).
- **Removed client exports**: `JobDataView` and the `JobsProvider` / `useJobDataLink` / `LinkResolver` / `LinkResolution` link-resolution context, with their subpaths. `JobJsonBlock` no longer takes part in link resolution — it renders the payload as plain pretty-printed JSON, so it loses its `stringifyWithLinks` export and the offset bookkeeping behind it.
- `JobOverview` uses the shared `formatDuration` from `@groot/shell/lib/utils`; `@groot/jobs` no longer depends on `dayjs`.
- **Removed tests**: `tests/server/jobs/constants.test.ts` and `validation.test.ts`; their unique assertions (the state list, `?state=` validation, limit/offset and `retryLimit` coercion) moved into `queue.test.ts` and `routes.test.ts`.
