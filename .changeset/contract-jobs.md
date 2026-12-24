---
"groot": minor
"@groot/jobs": minor
---

The jobs API (`/api/v1/jobs`) has one contract, `jobsContract`
(`@groot/jobs/server/wire-types`), which `jobRoutes` answers and `jobsApi`
calls. Every export of `@groot/jobs` is still there, and the requests and the
answers are the same as before, so nothing has to change, with five exceptions
at the edges:

- `jobsApi` calls with an empty id, `.` or `..` reject before a request is sent.
  An id or a schedule name with a slash is now encoded.
- `jobsApi` calls reject with `NO_DATA` when a success has no data, where they
  used to resolve. The server always sends data, but a test that stubs one of
  them with an empty `204` has to answer as the server does, with
  `{ success: true, data: { success: true } }`.
- `GET /jobs/stats` counts only the states in `@groot/jobs/lifecycle`. A row that
  your code wrote in another state used to add a count of its own.
- The API sends the columns that `wire-types.ts` names. If you added a column to
  the kit's `jobs`, `job_schedules` or `job_logs` table, the typecheck fails
  there until you name it.
- `z.infer<typeof createJobSchema>["data"]` is `JSONType`, and was `unknown`, in
  `scheduleJobSchema` too. Code that assigns an `unknown` to it stops compiling:
  parse the value, or cast it to `z.JSONType`.
