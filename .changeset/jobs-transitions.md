---
"@groot/jobs": minor
---

refactor(jobs): one transitions module and one runner

- New `@groot/jobs/server/transitions`: `enqueue(spec)` is the only insert into
  `jobs` (used by `addJob()`, schedule fires and `rerun`), and
  `apply(job | jobId, event)` runs each lifecycle action and tick outcome as one
  compare-and-set `UPDATE … RETURNING`. It owns the not-found
  (`JOB_NOT_FOUND`) and wrong-state (`400`, now with code
  `JOB_ACTION_NOT_ALLOWED`) errors, and `getJobById` (re-exported from
  `queries`).
- One retry policy: a job that times out while `active` now backs off like a
  handler failure (`runAt = now + retryDelay × 2^retryCount`), logs
  "Job <name> timed out" to `job_logs` and calls `reportError()`. Before, it was
  retried immediately with no log line and no report. A failure is reported
  only by the writer whose compare-and-set wins.
- Every transition that lands a job in `created` and due nudges the inline tick,
  so `resumeJob()` (and `rerunJob()`, a schedule fire, a zero-delay retry) now
  runs promptly on Workers instead of waiting for the next cron fire.
- Tick outcomes are guarded by the claim's `startedAt` too, so a run that
  outlived its timeout cannot overwrite the attempt that replaced it.
- New `JobRunner` / `jobRunner` in `@groot/jobs/server/tick` owns the handler
  registry, the in-flight tick and its re-run request, the poll timer and the
  housekeeping schedule; `jobRunner.reset()` gives tests fresh state.
  `worker.ts` is now functions over it, and `worker.ts` and `tick.ts` no longer
  import each other.
- Deprecated: `clearJobHandlers()`; use `jobRunner.reset()`.
