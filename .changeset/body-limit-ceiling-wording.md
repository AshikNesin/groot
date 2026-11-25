---
"groot": patch
---

`defaultBodyLimit`'s ceiling branch now answers with the matched route limit's own `onError` wording. When other middleware (a session guard, a rate limiter) runs before a route's `routeBodyLimit`, the default can no longer step aside for the route's limit; the ceiling it keeps instead used to fall back to Hono's bare 413, losing the route's refusal message. It now reuses the declaring route's `onError`, so an oversized body gets the route's words through the app's error handler either way.
