---
"@groot/shell": minor
"@groot/jobs": minor
---

feat(shell): one mutation-feedback module, `@groot/shell/lib/feedback`

Four idioms for "run, toast, invalidate" worded the same failure four ways:
a fixed "Unable to update setting" hid "Invalid JSON format", the jobs
dashboard showed "Bad Gateway", "Failed to fetch" or a raw `SyntaxError`, and
WebAuthn errors were worded twice. Now:

- `describeError(error, fallback)` words every failure once: the server's
  envelope message (`ApiError.fromServer`), an offline sentence for a request
  that never left (`NetworkError`, which `apiClient` now throws, or a `fetch`
  `TypeError`), a row of the one WebAuthn table (`WEBAUTHN_MESSAGES`,
  `describeWebAuthnError`), the message of a plain `Error` the action threw,
  else the fallback.
- `useAction(action, { confirm?, success?, errorTitle?, fallback, invalidate?, onSuccess? })`
  returns `{ run, isPending }`: it confirms, runs once at a time, toasts and
  awaits the invalidations. `toastError` and `toastSuccess` are the toasts on
  their own.
- `PasskeyManager`, the settings page, the jobs dashboard (`useJobActions`,
  `AddJobDialog`, `ScheduleJobDialog`, `ScheduledJobsPanel`) and the Todos
  reference page use it. `useJobActions()` also returns `isPending`.
- `loginErrorDescription` is a 401 wrapper over `describeError`; a status-line
  `ApiError` (not from the server) now reads as the fallback.
- New `parseJobData(text)` in `@groot/jobs/client/utils` refuses a payload
  that is not JSON with a sentence.
- Deprecated: `useToastMutation` and `withJobToast`; both keep working and
  now word errors with `describeError`.
