# Development workflow

Day-to-day commands, the conventions every module follows, and adding a
feature end to end.

## Commands

| Command                                                                                             | What it does                                                                                                                |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                                                                          | Migrate + seed SQLite, then Hono + Vite (HMR) on one port, under portless                                                   |
| `pnpm dev:worker`                                                                                   | Build the client, run the Worker in workerd with a local D1 and R2                                                          |
| `pnpm check` · `pnpm lint` · `pnpm format`                                                          | Vite+ (Oxlint + Oxfmt)                                                                                                      |
| `pnpm typecheck` · `typecheck:client` · `typecheck:kit`                                             | Server (with `scripts/` and `.groot/`), client and e2e programs · client only · the kit consumer fixture                    |
| `pnpm test` · `pnpm test:watch`                                                                     | Server tests (Vitest, in-memory SQLite per file)                                                                            |
| `pnpm test:client` · `pnpm test:all` · `pnpm test:e2e`                                              | Client tests (jsdom) · both suites · Playwright                                                                             |
| `pnpm build`                                                                                        | `dist/client` (Vite) + `dist/server/bundle.js` (esbuild) + `dist/server/drizzle`                                            |
| `pnpm verify`                                                                                       | Every check CI runs, on the working tree. Replaces `dist`. [Details](./testing.md#continuous-integration)                   |
| `pnpm start`                                                                                        | Run the production bundle                                                                                                   |
| `pnpm check:boot`                                                                                   | Boot the build from a copy with only production dependencies                                                                |
| `pnpm check:worker`                                                                                 | Dry-run the Workers bundle into `tmp/worker-build`                                                                          |
| `pnpm db:generate [--name x]`                                                                       | drizzle-kit: schema diff → `apps/web/drizzle/NNNN_x.sql`, then refreshes `apps/web/drizzle/index.ts` for the Worker         |
| `pnpm db:migrate` · `pnpm db:migrate:worker`                                                        | Apply migrations to the local SQLite file · to remote D1 ahead of a deploy (optional; the Worker migrates on first request) |
| `pnpm db:seed`                                                                                      | Three todos (idempotent; also applies migrations)                                                                           |
| `pnpm db:studio`                                                                                    | Drizzle Studio on the local database                                                                                        |
| `pnpm check:tokens` · `check:closure` · `check:coverage` · `check:changesets` · `check:pnpm-policy` | Design tokens · bundle imports are declared deps · test-area ownership coverage · changeset gate · install-hardening policy |

## Conventions

| Convention           | Detail                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| One contract         | `defineContract()` holds a slice's paths, request schemas and response schemas, for server and client ([why](../adr/0007-one-contract-per-api-slice.md))     |
| Validate first       | The contract's schemas; `parseId(params.id)` for an id. In a plain router, `parseBody(c, schema)` or `parseQuery`, never `c.req.json()`                      |
| Return the envelope  | `contractRoutes` adds it to what a handler returns. In a plain router, `ok(c, data, status?)` or `noContent(c)`                                              |
| Throw Boom           | `Boom.notFound()`, `Boom.badRequest()`, …; never build error JSON by hand                                                                                    |
| Query builder only   | `db.select() / insert() / update() / delete()`; no transactions; raw `sql` only where Drizzle cannot express it                                              |
| Timestamps           | `integer({ mode: "timestamp_ms" })`; reuse `timestamps` from `@groot/core/database/schema`                                                                   |
| Logging              | `logger.info({ data }, "message")` from `@groot/core/logger`; no `console.log`                                                                               |
| Runtime-neutral code | Web APIs in `packages/` and `apps/web/src/server/`; `node:` imports only in [the Node files](./architecture.md#bootstrap-and-the-two-runtimes)               |
| Config and env       | Tunables from `config.*`, secrets from the validated `env`, never `process.env`; adding one: [Configuration](../reference/config.md#env-vs-config)           |
| Imports              | `vite-plus/test` in tests; `@groot/core/<path>` to the module itself (`@groot/core/auth/auth.service`; feature folders have no barrel); `@groot/jobs/server` |
| Auth guard           | `access` in the slice's `defineFeature()`: `"session"`, `"admin"` or `"public"`; `requireUser(c)` for the caller                                             |

## Adding a feature end to end

The todo feature is the reference. Copy from its files, which are typechecked
and tested on every PR, not from a doc. A feature's files go in
`apps/web/src/server/api/<feature>/`. The steps use a feature named `post`.

1. **Table.** Add it to
   [`db/schema.ts`](../../apps/web/src/server/db/schema.ts) next to `todos`,
   with `...timestamps`. Run `pnpm db:generate --name add_posts`, review the
   SQL, and commit it with the regenerated `index.ts` and `meta/`. `pnpm dev`
   applies it on the next start. See
   [Database migrations](./database-migrations.md).
2. **Contract**, after
   [`todo.schema.ts`](../../apps/web/src/server/api/todo/todo.schema.ts): the
   request schemas, the response schema with dates as ISO strings, and
   `postsContract`, which names each endpoint. The client bundles this file, so
   import only `zod` and `@groot/core/contract`. Write the update schema out
   field by field. `.partial()` keeps the create schema's defaults, so an update
   that omits a field would reset it.
   [The contract](../features/todos.md#the-contract) covers queries, uploads and
   downloads.
3. **Service**, after
   [`todo.service.ts`](../../apps/web/src/server/api/todo/todo.service.ts).
   Import `db` from `@groot/core/database`. Let the write itself check that the
   row exists: `update` and `delete` end in `.returning()`, and an empty result
   throws `Boom.notFound()`. Another request can delete the row between a
   `findById` and the write: see
   [Writes that depend on a read](#writes-that-depend-on-a-read).
4. **Feature**, after
   [`todo.feature.ts`](../../apps/web/src/server/api/todo/todo.feature.ts). Add
   it to `features` in [`app.ts`](../../apps/web/src/server/app.ts). It declares:
   - `access`, who may call it: `"session"`, `"admin"` or `"public"`. A public
     feature also names its `open` routes: see
     [Endpoints that differ in who may call them](#endpoints-that-differ-in-who-may-call-them).
   - `base` and `routes`: `contractRoutes()` with one handler per endpoint, which
     calls the service and returns its result. A handler that acts on the user's
     own data takes `{ c }` and calls `requireUser(c)` from
     `@groot/core/utils/controller.utils`.
   - `jobs`, if it has any: see [Adding a background job](#adding-a-background-job).
   - `tools`, if agents should use it: see
     [Adding tools](../features/mcp.md#adding-tools).
5. **Tests** in `tests/server/app/`, after
   [`todos.test.ts`](../../tests/server/app/todos.test.ts). It also checks the
   wire type against the table, so a new column fails the typecheck until the
   wire type has it. Every test file gets its own in-memory database with
   migrations applied. A new MCP tool also joins the exact list of tools in
   [`web-app.test.ts`](../../tests/server/app/web-app.test.ts). See
   [Testing](./testing.md).
6. **Client.** Follow [Extending the client](../features/client.md#extending-the-client).

What you leave out fails:

| Left out                                 | Fails                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `access`, or the `open` of a public one  | `pnpm typecheck`                                                              |
| The guard of a route in a public feature | The boot, unless `open` names the route                                       |
| The feature in `features`                | The boot, or `tests/server/core/app-features.test.ts` when no file imports it |
| A job in `jobs`, a tool set in `tools`   | The boot, or the same test and `tests/server/jobs/registration.test.ts`       |
| `defineFeature()`: a route on the app    | `pnpm check` (lint rule R18)                                                  |

The boot also refuses two features with one name or one path. Every test boots
the app, so what stops the boot fails `pnpm test`.

### Endpoints that differ in who may call them

A public feature names each route that answers a signed-out caller in `open`, as
the router has it: `open: ["POST /", "GET /by/:tag{[a-z]+}"]`. Every other route
needs a guard before it, or the app does not boot. `requireSession` and
`requireAdmin` from `@groot/core/session` are guards, and so is
`adminAuthMiddleware`. The boot reads the route table, so it sees wildcards and
patterns. Middleware with no guard before it counts as a route (`ALL /*`),
because it can answer.

A slice with signed-in and public endpoints, such as a form and its public
submission, is one of these:

- two features, each with a `base` of its own, which may share a folder and a
  service;
- one public feature whose other routes run `requireSession` first, as
  [`auth.routes.ts`](../../packages/core/src/auth/auth.routes.ts) does.

### Routes outside `/api/v1`

A webhook or another path outside `/api/v1` is a public feature with a `path`
from the root in place of `base`: `path: "/webhooks/stripe"`. Its `open` routes
check their own caller. Add the path to both `isServerRoute` in
`apps/web/src/server/static-assets.ts` and `run_worker_first` in
`wrangler.jsonc`, or the client answers it on Workers.
[`static-assets.test.ts`](../../tests/server/app/static-assets.test.ts) fails
when `isServerRoute` misses a route, and `pnpm verify:static` when only one of
the two has it. That test belongs to the app and does not sync, so a child
project that adds such a path copies it.

## Writes that depend on a read

Another request can change a row between your read and your write. Lint rule R15
fails when a function reads a table or kv key and then writes it. Let the write
do the check:

| To                                 | Write                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| Change a row only in a given state | `where(and(eq(todos.id, id), eq(todos.state, "open")))` with `.returning()`; no row back means no |
| Insert a row unless one exists     | `.onConflictDoNothing().returning()` on a unique column                                           |
| Count up or down within a limit    | an SQL increment, with the limit in the `WHERE`: `gt(users.credits, 0)`                           |
| Use, claim or change a kv entry    | `take`, `add`, `claim` or `update`: see [Key-value store](../features/kv.md)                      |

R15 cannot tell whether a write depends on the read before it. When it does not,
disable the rule on that line and say why:

```ts
// oxlint-disable-next-line repo/no-read-then-write -- the copy is a new row
await db.insert(todos).values({ title: row.title });
```

That is right in three cases:

- An insert copies a row that was read, or follows an unrelated read of the
  table, and no rule limits how many rows there may be.
- A delete or update picks its rows by a state held in a variable, such as
  `eq(todos.completed, done)`, after a count.
- An SQL increment follows a read that decides nothing. If the read only checks
  that the row exists, drop it and use the empty `RETURNING`. If it checks a
  limit, it is a race: two requests can both spend the last credit.

A clean run does not prove there is no race. R15 does not see:

- a read in another file, in an object method or in a `.then()` callback;
- a write inside a helper (it follows helpers in the same file for reads only);
- `db.$count()`;
- a kv store passed as a parameter or held on `this`;
- a stale value: an extra column, `sql` or `or()` in the `WHERE`, or an
  `onConflictDoUpdate`, counts as a check even when it checks the wrong thing.

## Adding a background job

1. Define the job in `<feature>.jobs.ts` with `defineJob(name, schema, handler)`,
   after [`todo.jobs.ts`](../../apps/web/src/server/api/todo/todo.jobs.ts). What
   the handler returns is stored as the job's output, so it must be
   JSON-serialisable.
2. List it in the `jobs` of its feature. A job left out fails the boot.
3. Queue it with its `enqueue()`, through `POST /api/v1/jobs`, or on a cron with
   its `schedule()`. [Background jobs](../features/jobs.md#queueing-and-managing)
   has the options.
4. Test it after
   [`todo.jobs.test.ts`](../../tests/server/app/todo.jobs.test.ts). The test
   setup registers the app's jobs, so do not register yours again. Jobs do not
   run on their own in tests: call `await runTick()` after `enqueue()` and assert
   on the row.

## Client tips

| Concern       | Where                                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes        | `apps/web/src/client/App.tsx` (React Router)                                                                                                                                  |
| Data fetching | `usePageQuery` hooks next to the page (e.g. `pages/todo/hooks`), shown with `<QueryView>`, both from `@groot/shell/lib/query-view`                                            |
| Mutations     | `useAction` from `@groot/shell/lib/feedback`: confirm, run once, toast (errors worded by `describeError`), invalidate                                                         |
| API calls     | `contractClient(postsContract)` from `@groot/shell/lib/contract-client`: one typed function per endpoint, sent through `apiClient`                                            |
| Auth state    | `useAuthStore` from `@groot/shell/store/auth` (Zustand; the user, sign-in, sign-out)                                                                                          |
| UI components | `@groot/ui`; rules in [DLS](../features/dls.md), enforced by `pnpm check:tokens`                                                                                              |
| Page chrome   | `PageLayout` from `@groot/shell/components/layout/PageLayout` (there is no `…/layout` barrel; on a case-insensitive filesystem that path resolves to `components/Layout.tsx`) |

## Iteration loop

1. `pnpm dev` (server restarts on change via `tsx watch`; the client has HMR)
2. Change code
3. `pnpm test` (or `pnpm test:watch`) and `pnpm check`
4. Schema changed? `pnpm db:generate` and commit `apps/web/drizzle/`
5. Touched `packages/*/src`, `packages/*/package.json`, `apps/web/drizzle` or `.groot/`? `pnpm changeset`, or a `.no-release/` reason for an internal change; `pnpm check:changesets` names what is missing
6. Update docs if behaviour changed
