---
"@groot/core": minor
---

A route declares its own body limit with `routeBodyLimit(bytes)` (`@groot/core/middlewares/body-limit.middleware`), and the app's 1 MB `/api/*` limit skips every request such a route matches, so the limit holds wherever the router is mounted. Storage uploads use it for their 100 MB limit, so `createApp()` no longer hard-codes `/api/v1/storage/files/upload`, and mounting the storage router elsewhere keeps large uploads working. Streamed bodies are still counted as they arrive. `CreateAppOptions.uploadPaths` still works but is deprecated: declare the limit on the route instead.
