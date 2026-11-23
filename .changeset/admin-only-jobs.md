---
"@groot/jobs": minor
"@groot/core": minor
"@groot/shell": minor
"groot": minor
---

The jobs API (`/api/v1/jobs`) is admin-only. Its own comment called it an admin
API, but it only required a session, so any signed-in user could create jobs
with arbitrary payloads, overwrite schedules and purge the queue. Every route
now answers `403` to a session that is not an admin.

Users gain an `isAdmin` column. It is read from the database row on every
request, never from the session token, so promoting or demoting an account
takes effect at once. `requireAdmin` (`@groot/core/session`) is the guard, and
`jobRoutes` applies it itself, so any app that mounts it is covered.

- The first account (first-run setup) is an admin. On an existing install the
  migration promotes the lowest-id account, so someone can still open the
  dashboard after upgrading.
- `SessionUser` and `/auth/me` include `isAdmin`.
- A `NavDestination` can be `adminOnly`: `useShellConfig()` hides it from
  non-admins in the sidebar, the account menu and ⌘K, and
  `<ProtectedRoute adminOnly>` keeps them off the page. The Jobs page is marked
  this way in the app.
