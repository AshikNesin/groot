---
"groot": minor
"@groot/core": patch
"@groot/jobs": patch
"@groot/shell": minor
"@groot/web": minor
---

fix: tighten the implicit state machines in auth, passkeys, jobs and todos

- core: deleting a passkey is one compare-and-set statement, so two
  concurrent deletes can no longer remove a user's last passkey. Passkey
  challenges record what they were issued for: a sign-in challenge no longer
  verifies a registration, and a registration challenge verifies only for the
  user it was issued to.
- jobs: every move back to `created` clears `startedAt` and `completedAt`, so a
  resumed job no longer shows a start time. Every job delete goes through
  `deleteJobsWhere`, which drops the job's logs with it. `stop()` drops a
  re-run the in-flight tick asked for.
- shell: `selectAuthStatus(state)` reads the session as one value (`unknown`,
  `signedOut`, `signedIn`). A failed sign-in no longer signs a signed-in user
  out locally, a `checkAuth()` answer that arrives after a sign-in is dropped,
  and `/login` waits for the setup check instead of flashing its form.
- web: todos gain `completedAt` (migration `0002_todo_completed_at` backfills
  it from `updatedAt`), and `todo-cleanup` ages done todos by it, so editing a
  done todo no longer restarts its cleanup clock.
  A `PUT /todos/:id` that leaves out `completed` no longer reopens a done
  todo: `updateTodoSchema` stopped inheriting `completed`'s default.
