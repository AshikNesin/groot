---
"groot": minor
"@groot/core": minor
"@groot/jobs": minor
---

chore(deps): upgrade Hono 4.13 to 5.0

`hono` moves from `^4.13.17` to `^5.0.0` in the root, `@groot/web`,
`@groot/core` and `@groot/jobs`. `@hono/node-server` stays at 2.1.6; its peer
range already accepts Hono 5.

Hono 5 hit one call site. `c.req.json()` now returns `Promise<unknown>`, so the
OAuth form reader in `@groot/core/mcp/mcp.routes` (`readForm`) reads the parsed
body as `unknown` and skips bodies that are not objects. String fields come
through as before. No other breaking change from the v5 migration guide
applies: the repo is ESM with `moduleResolution: "bundler"`, uses no runtime
adapters, signed cookies or Hono JSX, and its `*` routes behave the same.

Child projects: Hono 5 needs Node 22.12 or later (groot already requires
Node 24). A child whose own code passes `c.req.json()` or `c.req.query()`
around may see new type errors where the value is now `unknown` or may be
`undefined`.
