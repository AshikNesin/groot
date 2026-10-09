---
"groot": patch
"@groot/core": patch
---

fix(settings): session-authorize app settings writes — the UI write path was dead code

`PUT`/`DELETE /api/v1/settings/:key` required an `x-admin-auth-key` header that the browser client never sends, so every signed-in user clicking "Add Setting", "Save changes", or "Delete" received a 401 — and the axios 401 interceptor then cleared their session and bounced them to `/login`. Writes are now authorized by the session (the router already mounts behind `jwtAuthMiddleware`), matching the settings UI that has always shipped. The admin key remains reserved for machine endpoints (`POST`/`GET /auth/users`).

Covered by an e2e round trip: create → edit description + JSON → save → full reload → persisted → delete via confirm dialog.
