---
"groot": minor
"@groot/core": minor
---

Fixes from tiny-agents: `Boom.upstreamFailed` (424) for a failed dependency, and the error handler answers 502/504 as 424, which Cloudflare's proxy passes through instead of replacing with its own page. `RP_ID` now defaults to `ORIGIN`'s hostname, so production needs only `ORIGIN`. Login accepts any non-empty password, so a short wrong one is "invalid credentials", not a length-policy error.
