# Architecture

How the server is put together and the conventions every feature module
follows. The same Hono app runs on Node and on Cloudflare Workers; only the
entry file differs.

## Layout

```
packages/core/src/                 # Boilerplate (synced)
├── app.ts                         # createApp(): middleware, /health, /ready, error envelope
├── bootstrap.ts                   # env → config → logger → db → storage → error reporter
├── env.ts · config.ts             # Zod env schema · typed AppConfig + defineConfig()
├── context.ts                     # AsyncLocalStorage request context, waitUntil()
├── types.ts                       # AppEnv (Hono generics), AuthUser
├── contract.ts                    # defineContract(): an API slice's paths, request and response schemas
├── contract-routes.ts             # contractRoutes(): the router that answers a contract
├── feature.ts                     # defineFeature(): a feature's access, routes, jobs and MCP tools
├── database/                      # db handle (index.ts), core tables (schema.ts), Node driver (node.ts), D1 migrator (d1.ts)
├── auth/ passkey/ settings/       # Reusable features (feature + routes + service + schema); import the module, there is no barrel
├── mcp/                           # MCP endpoint, its OAuth 2.1 server and API keys (features/mcp.md)
├── storage/                       # StorageAdapter contract, local/R2/memory adapters, routes
├── kv/ logger/ errors/            # kv table store · structured logger + breadcrumbs · HttpError, Boom, toHttpError, reporting seam
├── session/                       # startSession() / endSession() / requireSession guard; JWT (token.ts), cookie (cookie.ts)
├── notification/                  # startup notification the Node entry sends in production
├── middlewares/                   # request logger, admin key, rate limit, error handler
└── utils/                         # ok()/noContent(), parseBody()/parseQuery()/parseId(), password

packages/jobs/src/server/          # queue, transitions, tick (runner), worker, dashboard API — see features/jobs.md

apps/web/src/server/               # App-owned (not synced)
├── app.ts                         # the app's `features`; startWebApp(): bootstrap + registerJobs() + createWebApp()
├── config.ts                      # defineConfig() overrides
├── entry.node.ts · entry.worker.ts
├── db/schema.ts                   # app tables; drizzle-kit entry (re-exports core + jobs tables)
├── db/node.ts                     # openDatabase(url): SQLite with migrations applied (Node entry, scripts, tests)
├── mcp/server.ts                  # createMcpServer(caller): the MCP server that the features' tools join
└── api/<feature>/                 # <feature>.feature.ts, .service.ts, .schema.ts, .jobs.ts, .mcp.ts
```

## File roles

A file's name says what it holds and who may import it.

| File                                | Holds                                                                      | Imported by                                 |
| ----------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------- |
| `<feature>.feature.ts`              | The `defineFeature()` call: access, routes, jobs, MCP tools                | The app's `features` list                   |
| `<feature>.schema.ts`               | Zod schemas, wire types and the slice's contract; imports only `zod` (R14) | Server and browser                          |
| `<feature>.routes.ts`               | The router that answers the contract                                       | The feature file                            |
| `<feature>.service.ts`              | The work: queries and rules, no HTTP                                       | Routes, jobs, tools, other services         |
| `<name>.internal.ts(x)`             | A second job of the public module beside it                                | Files of the same package, by relative path |
| `index.ts` in a library folder      | The folder's public names (`logger/`, `errors/`, `kv/`, `session/`)        | Anyone                                      |
| `node.ts`, `entry.node.ts`, `d1.ts` | Code for one runtime (R2)                                                  | That runtime's entry                        |

When a public module grows a second job, move that job to a sibling
`*.internal` file and keep exporting the same names from the public module.
`packages/core/src/logger/index.ts` does this for the scrubber and the
breadcrumbs. A private module is not an entrypoint, so a later change can
rename or delete it without a major ([groot sync](./sync.md#private-modules)).
In `@groot/core` and `@groot/shell` every other file is a public entrypoint,
so a new file without the suffix is a new public API.

`@groot/ai` lists its entrypoints in `package.json`, so a file there with no
entry is already private and needs no suffix.

## Request flow

```
HTTP request
  → requestLoggerMiddleware   request id (x-request-id), child logger, AsyncLocalStorage context, one log line
  → cors                      config.cors.origins + the app's own ORIGIN, with credentials
  → bodyLimit                 1 MB on /api/*; a route that declares its own (routeBodyLimit) owns its limit
  → requireSession            unless the feature is public; an admin feature also runs requireAdmin
  → router                    the routes of a feature listed in apps/web/src/server/app.ts
  → contractRoutes            parses the request and the answer with the contract's schemas, adds the envelope
  → handler                   service call; returns the data
  → service                   Drizzle query builder → SQLite
  → errorHandler              toHttpError(thrown) → { success: false, error: { code, message, details } }
```

`createApp({ features })` mounts each feature behind the guard its `access`
names:

| `access`  | Anonymous | Signed in | Admin | Kit features                   |
| --------- | --------- | --------- | ----- | ------------------------------ |
| `public`  | yes       | yes       | yes   | auth, passkey, MCP             |
| `session` | `401`     | yes       | yes   | storage, settings, MCP account |
| `admin`   | `401`     | `403`     | yes   | jobs                           |

`public` adds no guard. Each route of a public feature has one of its own or is
named in the feature's `open`, or the app does not boot.
Anything else under `/api/v1` needs a session: an unknown path there answers an
anonymous caller `401` and a signed-in one `404` `NOT_FOUND`, in the same
envelope. [ADR 0008](../adr/0008-one-declaration-per-feature.md) has the reasons.

## Writing a feature module

A feature is one folder, `apps/web/src/server/api/<feature>/`: a contract, a
service that calls Drizzle directly (there is no model layer), optionally jobs
and MCP tools, and the `defineFeature()` call that ties them together and says
who may call them. The client calls the same contract, so the two cannot drift apart
([ADR 0007](../adr/0007-one-contract-per-api-slice.md)).
[Development workflow](./development.md#adding-a-feature-end-to-end) lists the
steps; [Todos](../features/todos.md) is the reference module. `contractRoutes`
parses and answers with these helpers, which its handlers and a plain Hono
route outside a contract can call too:

| Helper (`@groot/core/utils/…`)                    | Does                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| `parseBody(c, schema)` (async)                    | JSON body through Zod; bad JSON or validation → 400 with field details |
| `parseQuery(c, schema)`, `parseParams(c, schema)` | Query string / route params through Zod                                |
| `parseInput(input, schema)`                       | Any other input, such as `{ id: params.id }` in a contract's handler   |
| `await parseForm(c, schema)`                      | Multipart / urlencoded body through Zod (repeated fields are arrays)   |
| `parseId(value)`, `parseStringParam(value)`       | Positive integer id / required string param, else 400                  |
| `requireUser(c)`                                  | The signed-in `AuthUser` (`userId`, `email`, `isAdmin`), else 401      |
| `clientIp(c)`                                     | The client's address from the runtime's resolver, or `unknown`         |
| `ok(c, data, status = 200)`                       | `{ success: true, data }`                                              |
| `noContent(c)`                                    | 204                                                                    |
| `fail(c, error, status)`                          | `{ success: false, error }` (used by the error handler)                |

Errors come from `@groot/core/errors`. Throw a `Boom.*` factory for expected
failures (`badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`, …).
Each takes `(message?, data?, code?)`: `data` becomes `error.details` and
`code` is any string (`Boom.notFound("Job not found", null, "JOB_NOT_FOUND")`);
`Boom.boomify(err, { statusCode })` covers any other status. The error handler
normalises whatever was thrown with `toHttpError()`: an `HttpError` passes
through, SQLite constraint failures are mapped (`UNIQUE` → 409, `FOREIGN KEY` /
`NOT NULL` / `CHECK` → 400), and Hono's `HTTPException` keeps its status. A
4xx logs a warning. A 5xx or anything unrecognised logs an error with the
request's breadcrumbs and goes to `reportError()`; an unrecognised error
returns a 500 whose message is only shown in development.

## Database

Drizzle on SQLite, nothing else. `db` from `@groot/core/database` is a live
binding set by `bootstrap()`: better-sqlite3 (sync driver) on Node, D1 (async
driver) on Workers. Code that `await`s the query builder works on both. Rules:
query builder only, timestamps as `integer({ mode: "timestamp_ms" })`, JSON as
`text({ mode: "json" })`. D1 has no transactions, so calling `db.transaction()`
is a type error, and lint rule R7 also reports it where `db` is narrowed or
typed `any`. The exception is [an app that runs only on Node](#an-app-that-runs-only-on-node).
Tables live in three schema files; `apps/web/src/server/db/schema.ts` re-exports them
all and is the drizzle-kit entry. See [Database migrations](./database-migrations.md).

## Bootstrap and the two runtimes

`bootstrap({ env, config, db, storage, reportError })` wires, in order, env →
config → logger → db → storage → error reporter (see
[boot order](../reference/config.md#boot-order)). Nothing calls it directly:
both entries, `scripts/seed.ts` and the test setup go through
`startWebApp(runtime)` in `apps/web/src/server/app.ts`, which adds the app
config, registers the jobs of every feature and builds the app. A runtime supplies only
its env source and adapters:

|                | `entry.node.ts`                                                                                                                                       | `entry.worker.ts`                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| env            | `process.env` (+ `.env` via `process.loadEnvFile` when present)                                                                                       | Worker vars + secrets bindings                                                          |
| db             | `openDatabase(DATABASE_URL)` (`db/node.ts`), migrates on boot                                                                                         | `drizzle(env.DB)` (D1); `migrateD1()` on the first request of an isolate                |
| storage        | `localStorage(uploadsRoot(env))`: `UPLOADS_DIR`, else `uploads/` next to the SQLite file in production (`/data/uploads`), `./local/uploads` otherwise | `r2Storage(env.STORAGE)` when the bucket is bound                                       |
| client address | `peerClientAddress(getConnInfo)`: the socket peer, or the hop a `TRUSTED_PROXIES` proxy vouches for                                                   | `cloudflareClientAddress`: `cf-connecting-ip`                                           |
| rate limits    | `memoryRateLimitStore()`                                                                                                                              | `cloudflareRateLimitStore(env)`: the `*_RATE_LIMITER` bindings, else per-isolate memory |
| errors         | `@sentry/node` when `config.sentry.dsn` is set                                                                                                        | `@sentry/cloudflare` `withSentry`, same config                                          |
| client         | Vite middleware (dev) / `dist/client` + SPA fallback (prod); `isServerRoute()` keeps the app's own paths                                              | Static Assets; `run_worker_first` in `wrangler.jsonc` lists the same paths              |
| jobs           | `startWorkers()` poller when `config.jobs.enabled`                                                                                                    | `scheduled` handler → `runTick()`                                                       |
| shutdown       | `SIGTERM` / `SIGINT` → `/health` 503 → stop workers → close                                                                                           | n/a                                                                                     |

`packages/` and `apps/web/src/server/` stay runtime-neutral: Web APIs only
(`crypto.subtle`, `fetch`, `TextEncoder`), plus `node:async_hooks` and
`node:buffer`, which Workers provide under `nodejs_compat`. Lint rule R2 allows
other `node:` imports only in core's `database/node.ts` and `storage/node.ts`,
`packages/ai/src/node.ts` and the app's `db/node.ts` and `entry.node.ts`, and
stops neutral code from importing those files.

### An app that runs only on Node

Delete `apps/web/src/server/entry.worker.ts` and the `check:worker` step in
`.github/workflows/test.yml`. R2 and R7 then cover only `packages/`, so the
app's server code may import `node:` modules and Node-only files. If a package
of your own needs them, add `packages/<name>/**` to `NODE_FILES` in
`scripts/lint/boundaries.ts`.

`nodeDb()` from `@groot/core/database/node` returns `db` as the better-sqlite3
handle, with a sync `transaction()` whose callback cannot `await`:

```ts
nodeDb().transaction((tx) => {
  tx.insert(posts).values({ title }).run();
  tx.update(authors).set({ lastPostAt: new Date() }).where(eq(authors.id, authorId)).run();
});
```

It throws if `bootstrap()` was given any other database.

## Storage

`storage` from `@groot/core/storage` is whatever `StorageAdapter` the entry
injected: `put / get / head / delete / list / copy` over `/`-separated keys,
folders as common prefixes. Three adapters ship (local filesystem, R2 bucket
binding, memory for tests); another backend is one file implementing the
interface in `packages/core/src/storage/adapter.ts`. See [File storage](../features/storage.md).

## Rate limits and client addresses

`rateLimit({ window, message, binding })` in
`packages/core/src/middlewares/rate-limit.middleware.ts` counts requests per
client in the app's `RateLimitStore` (`packages/core/src/rate-limit/store.ts`):
`hit(key, rule)` answers `{ allowed, limit?, remaining?, resetAt? }`. Two
adapters ship, and `tests/server/core/rate-limit-stores.test.ts` runs one
contract suite against both:

- `memoryRateLimitStore()`: fixed-window counters, exact in one Node process.
  Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and
  `RateLimit-Reset`, and a 429 also `Retry-After`.
- `cloudflareRateLimitStore(bindings)` (`packages/core/src/rate-limit/cloudflare.ts`): each
  limiter's Workers Rate Limiting binding (`AUTH_RATE_LIMITER`, ...), shared
  by every isolate, with per-isolate memory for one that is not bound. A
  binding enforces its own limit and period from `wrangler.jsonc` and answers
  only yes or no, so its responses carry none of those headers.

The client is whatever the runtime's `ClientAddressResolver`
(`packages/core/src/utils/client-ip.ts`) says, read through `clientIp(c)`. The
entries pass the resolver and the store through `startWebApp()` to
`createApp({ clientAddress, rateLimitStore })` (see the table above). Each
`createApp()` call gets counters of its own, so test apps never share them.
An app given neither keeps working: it reads @hono/node-server's socket or
else `cf-connecting-ip`, and counts in a binding on `c.env` when the limiter
names one, else in memory. Tests pass a resolver
(`createTestApp({ clientAddress })`) instead of faking a socket.

## Body limits

`createApp()` caps every `/api/*` body at `bodyLimitBytes` (1 MB). A route
that takes bigger bodies declares its own limit with `routeBodyLimit(bytes)`
from `packages/core/src/middlewares/body-limit.middleware.ts`, as the storage
upload does with 100 MB; the app's limit skips every request such a route
matches, so the route's limit holds wherever its router is mounted. Both are
Hono's `bodyLimit`: a declared `Content-Length` over the limit is refused
before the body is read, and a streamed body is refused once it passes the
limit. The refusal is a bare 413 unless the route passes
`routeBodyLimit(bytes, { onError })`, whose handler can throw a worded
`Boom.entityTooLarge(...)`.

## Background jobs

The `jobs` table is the queue. `defineJob()` holds a job's name, payload schema
and handler. Its `enqueue()` inserts a row; `runTick()` claims due rows, parses
each payload and runs the handler; the Node poller or the Workers cron trigger
calls it. List a feature's jobs in its `defineFeature()`. Details in
[Background jobs](../features/jobs.md).

## Logging and request context

`logger` from `@groot/core/logger` is a small structured logger:
`logger.info({ userId }, "Signed in")`, `logger.child({ component })`, levels
`trace` … `fatal`. Output is a readable line outside production and JSON lines
in production (`configureLogger` is called by `bootstrap`). Before a record is
written, fields named like secrets (`password`, `secret`, `authorization`, …)
become `[REDACTED]` and every string goes through the app's scrubber, if one
is set with `setScrubber()`. A child can carry a record sink
(`logger.child(bindings, { sink })`, inherited by its children) that receives
every record whatever the console level; the jobs package persists job logs
this way.

The request context (id, start time, breadcrumbs, `waitUntil`) lives in AsyncLocalStorage:
`addBreadcrumb("auth", "token verified")` records a step that is attached to
the next error log; `waitUntil(promise)` keeps a Workers request alive for
background work and simply detaches on Node. `reportError(error, context)` is
the seam the entries point at Sentry.

## Key-value store

`kv` from `@groot/core/kv` is a JSON key-value API over the `kv` table with
optional TTL; app settings and passkey challenges use it. See [KV](../features/kv.md).

## Authentication

| Layer     | Routes                                                                         | Requirement                                                                                       |
| --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Public    | `POST /api/v1/auth/login`, `POST /api/v1/passkey/login/*`, `/health`, `/ready` | none (login routes: 20 requests / 15 min per IP)                                                  |
| Setup     | `GET` / `POST /api/v1/auth/setup`                                              | none, but `POST` only succeeds while no user exists (403 after; rate-limited as login)            |
| Protected | everything else under `/api/v1`                                                | JWT in the `token` httpOnly cookie or `Authorization: Bearer …` (`requireSession`)                |
| Admin     | `/api/v1/jobs` (the dashboard's API)                                           | a session whose account has `isAdmin` (`requireAdmin`): 403 for any other session                 |
| Admin key | `POST` / `GET /api/v1/auth/users`                                              | `X-Admin-Auth-Key` equal to `ADMIN_AUTH_KEY` (`adminAuthMiddleware`); 10 requests / 15 min per IP |
| MCP       | `/mcp`                                                                         | `Authorization: Bearer` with an OAuth access token or an API key ([MCP](../features/mcp.md))      |
| OAuth     | `/oauth/*`, `/.well-known/oauth-*`                                             | none (the `/oauth/*` endpoints: 60 requests / 15 min per IP)                                      |

The first account (first-run setup) is an admin. `isAdmin` is read from the
account's row on every request, never from the session token, so promoting or
demoting an account takes effect at once.

Passwords are PBKDF2-SHA256 through WebCrypto, at `config.auth.passwordIterations`
(100,000 by default: the most Cloudflare Workers allows, and what fits its free-plan
CPU budget). A hash stores the count it was made with, so one from another count still
verifies, and the next login re-hashes it: changing the count needs no migration. A
deployment on Node only can raise it, but only if the same database will never be served
by Workers, which would then verify each hash at several times the cost. The config
reference has the setting. Tokens are HS256 via jose, valid for
`config.auth.jwtExpiresIn` (30 days).

The session is one module, `@groot/core/session`
(`packages/core/src/session/index.ts`). A sign-in path (password login,
first-run setup, passkey login) has its service prove who the user is and
return the account; the route then calls `startSession(c, account)` once,
which mints the token, sets the cookie and returns the body every sign-in
route sends, `{ token, user }` (`SignInResponse`, with `user` exactly the
`SessionUser` fields; the token is for non-browser clients). `endSession(c)`
clears the cookie and ends the account's sessions: it bumps the account's
`tokenVersion`, and a token is minted with that value, so every outstanding
token of the account stops working, on every device. That is how a stolen
token is cut off, since its owner cannot say which one it is. A JWT cannot be
revoked on its own. `requireSession` is the guard: it reads the cookie, else the
bearer token, verifies it, checks the account still exists and that the token
is of its current `tokenVersion`, and sets
`c.get("user")`. It alone answers 401 `SESSION_INVALID`, the code the client
signs out on (R9); a wrong password or passkey is a plain 401 `UNAUTHORIZED`.

## Client

React Router 7 (`apps/web/src/client/App.tsx`), the session store
(`@groot/shell/store/auth`, Zustand: the user, sign-in and sign-out; the JWT
stays in the HttpOnly cookie), React Query over a `fetch` client
(`@groot/shell/lib/api`: `/api/v1` prefix, sends the cookie, unwraps `data`,
throws `ApiError`), `@groot/ui` primitives. See [Client](../features/client.md).

## Design principles

| Principle                 | What it means                                                           |
| ------------------------- | ----------------------------------------------------------------------- |
| One app, two entries      | Runtime-specific code lives only in `entry.node.ts` / `entry.worker.ts` |
| Feature isolation         | A feature is one folder: schema, service, routes, jobs, tools           |
| Parse at the edge         | Zod on every body, query and param; services receive typed data         |
| One envelope              | `ok()` / `noContent()` / thrown `Boom` — never hand-built JSON          |
| The database is the queue | Jobs, schedules, logs, kv are tables, not services                      |
| Boring persistence        | Query builder, no transactions, generated migrations                    |
