---
"groot": minor
"@groot/jobs": major
---

A job has one definition, `defineJob(name, schema, handler)`, which holds its name, the Zod schema of its payload and its handler. Queue it with `definition.enqueue(data)` or `definition.schedule(data, cron)`, both typed from the schema. List every definition in one `registerJobs([...])` call at boot. It throws when a loaded definition is missing, and `tests/server/jobs/registration.test.ts` finds one in a file the app never imports.

**Breaking: the jobs API checks what it queues.** `POST /api/v1/jobs` and `POST /api/v1/jobs/schedule` answer `400` `JOB_NOT_REGISTERED` for a name the process did not register. Such a job used to get a `201` and wait forever. They answer `400` `JOB_PAYLOAD_INVALID` for `data` the job's schema refuses. In a process that registers jobs, retry, resume and rerun give the same two answers for the job's name and its stored payload. The dashboard's bulk re-run shows how many jobs were refused and the first reason.

The worker parses the stored payload with the same schema before it calls the handler. A row that does not parse, such as one queued by an older release, is `failed` on its first run, without retries, with an error that names the field. A saved schedule whose stored payload does not parse queues a job that fails on every fire, until you replace the schedule.

`addJob`, `scheduleJob` and `registerJobHandler` are deprecated. They work as before, and a job registered with `registerJobHandler` has no schema, so its payload is not checked.

Upgrade a child project:

1. In each `<feature>.jobs.ts`, replace `registerJobHandler(name, handler)` with `defineJob(name, schema, handler)`. A missing payload is parsed as `{}`. Give a field that was optional a `.default()` or `.optional()`, so rows and schedules without it still parse. Neither accepts a stored `null` or a string such as `"30"` for a number, and `z.strictObject()` refuses an extra field. Check the `data` in your `jobs` and `job_schedules` tables, widen the schema where needed, and replace a schedule it refuses.
2. In `startWebApp()`, call `registerJobs([...])` once with every definition.
3. Replace `addJob(name, data)` with `definition.enqueue(data)`, and `scheduleJob(name, data, cron)` with `definition.schedule(data, cron)`. The new lint rule R13 refuses the three old functions outside `packages/jobs` and `tests/`.
4. Add the R13 row to the rule table in your `AGENTS.md`: "Define a job with `defineJob`, list it in `registerJobs()`, queue it with its `enqueue()`."
5. A process that serves the jobs API must register every job, even one that another process runs.
