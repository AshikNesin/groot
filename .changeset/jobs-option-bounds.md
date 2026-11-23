---
"@groot/jobs": patch
---

The jobs API has upper bounds where it had none. `retryLimit` is at most 100,
`retryDelaySeconds` and `delaySeconds` at most a year, `priority` within
±1,000,000, and one bulk-rerun names at most 500 jobs (the pagination limit).
Before, a request could schedule a job with a million retries or a delay past
the largest valid `Date`, or rerun thousands of jobs at once. The bounds live
in the route's Zod schema, so `addJob()` is unchanged for application code.
