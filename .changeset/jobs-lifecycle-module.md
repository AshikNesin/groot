---
"@groot/jobs": major
---

One job lifecycle module. Which action is allowed from which state now lives in `@groot/jobs/lifecycle`, and the queue, the jobs table and the job detail page all read it, so the buttons and the server rules cannot drift.

- **New `@groot/jobs/lifecycle`**: `JOB_STATES`, `JobState`, `VALID_JOB_STATES`, `isValidJobState`, `isTerminalJobState`, `JobAction`, `JOB_ACTIONS`, `canApplyJobAction(action, state)` and `allowedJobActions(state)`. Runtime-neutral, so both server and client import it. `@groot/jobs/server` re-exports it.
- **Moved**: `JOB_STATES`, `VALID_JOB_STATES`, `isValidJobState` and `JobState` left `@groot/jobs/server/constants`. Import them from `@groot/jobs/lifecycle` or `@groot/jobs/server`.
- **No lost updates**: `retryJob`, `cancelJob` and `resumeJob` are single compare-and-set updates (`WHERE id = ? AND state IN (…)`), and `deleteJob` is a single `DELETE … RETURNING`. A cancel that reaches a job the tick already completed no longer overwrites it. The status codes stay the same: 404 `JOB_NOT_FOUND` for an unknown job, 400 for a disallowed state. The 400 message is now `Cannot <action> a <state> job (allowed from: …)`.
- **Rerun is for finished jobs**: `rerunJob` (and each entry of `POST /bulk-rerun`) accepts only `completed` or `failed` jobs, which matches what the dashboard offers.
- **`useJobActions()`** (`@groot/jobs/client/useJobActions`) runs an action with the standard toast, the delete confirmation (now on the jobs table too, with the same wording as the detail page) and query invalidation. `JobActions` takes `{ job, onDeleted? }` in place of `state` plus five callbacks. `JobsTable` drops `onRetry`, `onRerun`, `onResume`, `onCancel` and `onDelete`. `useJobs()` no longer returns `handleRetry`, `handleRerun`, `handleResume`, `handleCancel` or `handleDelete`.
- **`useJobDetail()`** returns `{ job, logs, loading, error }`. Run actions through `useJobActions()` or `<JobActions job={job} />`. It fetches the logs right away (they used to wait 2 s for the first poll), then polls the job and its logs every 2 s while the job is `created` or `active`, and stops once the job finishes. Before, logs polled forever and the job status went stale. The module is now `useJobDetail.ts`, still at the same subpath.
