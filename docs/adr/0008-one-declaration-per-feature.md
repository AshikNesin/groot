# ADR 0008: One declaration per feature

- Status: **accepted**
- Date: 2026-12-24

## Context

A feature was wired in up to four places: its router in `createWebApp()`, on
either the open app or the guarded `api` sub-app, its jobs in `registerJobs()`,
and its MCP tools in `createMcpServer()`. Which guard it got depended on which
of two variables the line named, and nothing said which was meant.

That choice went wrong before. Three groups of AI endpoints were written without
a session check, which a review caught (`d4f8916`). The jobs API, which its own
comment called an admin API, asked only for a session until an audit (`cb37122`).
A new router on the open app still passed the typecheck, the lint, the dead
code check and every server test while it sent every todo to an anonymous
caller.

## Decision

- **A feature is one `defineFeature()` call**: its name, who may call it, its
  routes, its jobs and its MCP tools. The app is a list of features.
- **`access` is required and has no default.** It is `"public"`, `"session"` or
  `"admin"`, so an author cannot forget the guard without a type error.
- **`createApp({ features })` applies the guard**, in one place. A guarded
  feature gives a `base` under `/api/v1`, which the session guard covers. Only a
  public one may give a `path` elsewhere.
- **A public feature names its open routes.** `createApp()` reads the route table
  of its router. Each route has a guard before it (`requireSession`,
  `requireAdmin` or `adminAuthMiddleware`) or is named in `open`, by method and
  pattern. Otherwise the app does not boot, and the same holds for a name in
  `open` that matches no open route.
- **Names and mount paths are unique**, or the app does not boot.
- **A definition that no app uses stops the boot.** `defineFeature()` and
  `defineTools()` record what was loaded, as `defineJob()` does. A synced test
  loads the files that the app never imports.
- **Tests read the list.** A synced one checks each route of each guarded feature
  against its `access`. In groot, `web-app.test.ts` reads the whole app's table:
  only the probes and the `open` routes of its features may lack a guard.
- **Lint rule R18 refuses a route mounted on the app itself.**

## Alternatives considered

- **`mountPublic()` and `mountProtected()` helpers.** They name the guard, but
  jobs and tools stay in their own lists, and a test cannot ask the app what it
  mounted.
- **Finding features by their file name.** Workers have no file system, and the
  esbuild and wrangler builds have no glob import, so it needs generated code
  that is committed or built. An explicit list with a boot check fails just as
  early and shows in the diff.
- **`jobs` and `tools` as required keys**, set to `[]` or `null` when there are
  none. Of the app's eight features only todos has either, and the key does not
  catch a second job that was left out of the list. The boot check does.
- **Access per endpoint, in the contract.** The browser bundles the contract, and
  a reviewer would have to read each endpoint to know which ones are open. A slice
  that has both kinds is two features.
- **The contract and the handlers as fields of the feature**, in place of
  `routes`. Webhooks, MCP and the storage limiter need a plain Hono router, so
  there would be two ways to declare routes.

- **The open routes in a test**, as the first version had them. It sent a request
  to each route, so it passed a wildcard and a pattern that the made-up URL did
  not match. App tests also do not sync, so a child project had no such test.

## Consequences

- `auth` and `passkey` are public features, because a signed-out person signs in
  through them. Their other routes name their own guards, and the boot notices a
  missing one.
- The boot knows three guards. A route that checks its caller in another way, such
  as a webhook's signature, is in `open`. So is path-wide middleware (`ALL /*`),
  and that name then covers a handler added on the same pattern.
- The definitions are tracked for the process, not for one app, as jobs are. A
  loaded feature that is missing from the first `createApp()` stops it, even when
  a second app in the process was to list it. The boot cannot tell that apart
  from a forgotten feature, which is the mistake it is there to catch. Load the
  second app's features after the first app is built, with `await import()`.
- Importing a feature file means that the app must list it. The kit's routers
  keep their own files, so an app may still import one and mount it by hand.
- `createApp({ routes })` still works, for a child project that has not moved.
  Such a router brings its own guard. In a child R18 only warns until the next
  major.
- The order of the list does not matter. Public features are mounted first, then
  hand-mounted routes, then the guard, then `session` and `admin` features.
- An `admin` feature's MCP tools are listed for admins only. There is no other
  access check on tools: a public or a session feature's are for every caller the
  endpoint signs in.
