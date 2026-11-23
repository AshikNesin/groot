---
"groot": patch
---

Documentation only. The docs now describe the code as it is after the fixes in
this release, and state two limits that were left as they are:

- Storage is one shared namespace, not per user: every signed-in user can
  read, overwrite and delete every file. `docs/features/storage.md` says so,
  and how to scope it for a multi-user app.
- A Workers `ratelimits` binding cannot express the app's 15-minute windows
  (its `period` must be 10 or 60 seconds), and its limit is per location and
  approximate. `wrangler.jsonc` ships none, and
  "Rate limits on Workers" in the deploy guide sets out the trade-off.

Also corrected: `ADMIN_AUTH_KEY` needs 32 characters in production, an empty
`CORS_ALLOWED_ORIGINS` allows only the app's own origin, `SessionUser` has
`isAdmin`, the jobs API is admin-only with bounded options, and `embed()`
follows `baseUrl`.
