---
"@groot/jobs": minor
"@groot/core": patch
"groot": patch
---

Job housekeeping costs what it deletes, not what the tables hold.

- **Once per interval across isolates:** the 10-minute housekeeping gate was an
  in-memory timestamp, so every fresh Workers isolate swept again, up to once
  per cron fire. The last run time now lives in the `jobs:housekeeping:lastRunAt`
  kv row, claimed with one compare-and-set upsert; the in-memory check stays as
  a fast path for the Node poller.
- **No more orphan-log scan:** `housekeeping()`, `deleteJob()` and
  `purgeJobsByState()` delete the logs of the jobs they remove through the new
  `deleteJobLogs(ids)` (`@groot/jobs/server/logger`, chunked under D1's
  100-parameter limit) instead of `DELETE … WHERE job_id NOT IN (SELECT id FROM
jobs)`, which read every `job_logs` row. A job deleted while its handler runs
  has its late log rows removed when the tick finishes it.
- **Indexes:** `kv_expires_at_idx` (`@groot/core`) and
  `jobs_state_completed_at_idx` (`@groot/jobs`), in migration
  `0001_housekeeping_indexes.sql`. The Worker applies it on its next first
  request; Node on boot.

Logs orphaned before this release are no longer swept. To remove them once:
`DELETE FROM job_logs WHERE job_id NOT IN (SELECT id FROM jobs);`
