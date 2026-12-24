---
"groot": minor
"@groot/core": minor
"@groot/jobs": minor
---

A feature is one declaration. `defineFeature({ name, access, base, routes, jobs, tools })` from `@groot/core/feature` says who may call a slice and names its routes, jobs and MCP tools. `createApp({ features })` mounts each one behind the guard that its `access` names: `"public"`, `"session"` or `"admin"`. Leaving out `access` is a type error. A feature, a job or an MCP tool set (`defineTools()`) that no app lists stops the boot. ADR 0008 has the reasons.

The kit's slices are features too: `authFeature`, `passkeyFeature`, `storageFeature`, `appSettingsFeature`, `mcpAccountFeature`, `mcpFeature()` and `jobsFeature`. Every route answers as before. `jobRoutes` is deprecated and works as before. `Contract["base"]` is now typed `` `/${string}` ``, which `defineContract` already asked for.

Nothing has to move at once. `createApp({ routes })`, every router export and `registerJobs()` still work, alone or next to `features`. The new lint rule R18 reports `routes` in a `createApp()` call and a route mounted on the app it returns. In a child project it is a warning, so `pnpm check` still passes, and the next major of `groot` makes it an error. To upgrade a child project in one step, or feature by feature:

1. In `app.ts`, list the kit features you mount: `const features = [authFeature, passkeyFeature, storageFeature, …]`. Each is next to its router, such as `@groot/core/storage/storage.feature`. Pass them as `createApp({ features: [...features, mcpFeature(features, createMcpServer)] })`. Drop `MCP_OPEN_CORS_PATHS` from `openCorsPaths`, because `mcpFeature` brings it, and drop the routers from `routes(app)`.
2. Wrap each router of your own: `export const postsFeature = defineFeature({ name: "posts", access, base: "/posts", routes })`. A router on the guarded `api` sub-app is `"session"`, and one that also ran `requireAdmin` is `"admin"`. A router mounted on `app` itself is `"public"`, with a `path` from the root in place of `base` when it is outside `/api/v1`. Name its unguarded routes in `open`. The boot error lists them, so check that each one is meant to be open before you copy it.
3. First give each job a `defineJob()` definition, as this release's notes on typed jobs say. Then list the definitions in the feature's `jobs`, and call `registerJobs(features.flatMap((feature) => feature.jobs))`.
4. Turn `registerPostTools(server, caller)` into `export const postTools = defineTools("posts", (server, caller) => { … })`, set it as the feature's `tools`, and drop its call in `mcp/server.ts`.
5. Keep a router that has not moved in `routes(app)`. It is mounted before the session guard, so it needs a guard of its own. While that guard covers `/api/v1`, a request to a feature checks the session twice.
