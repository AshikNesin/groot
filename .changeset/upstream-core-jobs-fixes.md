---
"groot": patch
"@groot/core": patch
"@groot/jobs": patch
---

fix(core, jobs): quieter error logs, a worded passkey race, capped job logs

The error handler logs 4xx errors without a stack, and the session guard's
401 at debug (`isSessionInvalid()` in `@groot/core/session`). Registering a
passkey is one insert on the credential's unique index, so a second or racing
registration of the same credential gets "This passkey is already registered".
`GET /jobs/:jobId/logs` returns at most 500 lines and takes `?limit=` up to
that. A route's `routeBodyLimit` `onError` wording holds when an overlapping
route without a limit makes the app's default keep a ceiling.
