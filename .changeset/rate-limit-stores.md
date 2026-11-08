---
"@groot/core": minor
---

Rate limits count in a `RateLimitStore` the runtime supplies, and the runtime says who the client is.

- **Stores.** `rateLimit()` asks the app's store (`hit(key, rule)` → `{ allowed, limit?, remaining?, resetAt? }`). Two adapters ship: `memoryRateLimitStore()` in `@groot/core/rate-limit/store` and `cloudflareRateLimitStore(bindings)` in `@groot/core/rate-limit/cloudflare`, which uses each limiter's Workers Rate Limiting binding and memory for one that is not bound. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` whenever the store reports them, and a 429 also `Retry-After`; the Cloudflare binding reports only allowed or not, so its responses carry none.
- **Per app.** Each `createApp()` call gets counters of its own, so test apps no longer share one bucket per test file. `createApp({ rateLimitStore })` picks the store; without one, a binding on `c.env` wins as before, else memory.
- **Client address.** `createApp({ clientAddress })` takes a `ClientAddressResolver` (`@groot/core/utils/client-ip`): `peerClientAddress(peer)` for Node (the socket peer, or the hop a `TRUSTED_PROXIES` proxy vouches for, as before) and `cloudflareClientAddress` for Workers. `clientIp(c)` reads it. Without one, core still reads @hono/node-server's socket, else `cf-connecting-ip`.
- `AppEnv` variables gain `clientAddress` and `rateLimitStore`; `RateLimitOptions` gains `name`. The exported limiters (`authRateLimiter`, `storageRateLimiter`, `uploadRateLimiter`) are unchanged.

To adopt in an app: pass `clientAddress: peerClientAddress((c) => getConnInfo(c).remote.address)` and `rateLimitStore: memoryRateLimitStore()` from `entry.node.ts`, and `clientAddress: cloudflareClientAddress` and `rateLimitStore: cloudflareRateLimitStore(bindings)` from `entry.worker.ts`, through `startWebApp()` (`WebRuntime` now picks both from `CreateAppOptions`).
