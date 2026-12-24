---
"groot": minor
"@groot/jobs": major
---

**Breaking:** the names deprecated in jobs 3.0 are gone. Replace each:

- `clearJobHandlers()` (`@groot/jobs/server`): `jobRunner.reset()` from the same module.
- `withJobToast(action, successDescription, fallback, onSuccess)` (`@groot/jobs/client/utils`): `useAction(action, { success, fallback, onSuccess })` from `@groot/shell/lib/feedback`, then call its `run()`.
- `JobsQueryPatch` (`@groot/jobs/client/constants`): the setters of `useJobsFilter()` from `@groot/jobs/client/useJobsFilter`.
