# Changelog

## 3.8.1

### Patch Changes

- [#254](https://github.com/AshikNesin/groot/pull/254) [`73e98dd`](https://github.com/AshikNesin/groot/commit/73e98dd9e00a20a28e2fded9266da125f7a8d443) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A first visit downloads about a quarter of what it did: 338 kB, down from 1,360 kB. `pnpm build` stores each text file in `dist/client/assets` as `.br` and `.gz` beside the file, and the Node server sends those bytes to a browser that accepts them, so it compresses nothing per request. Workers is unchanged: Cloudflare compresses its assets. The starter's `App.tsx` loads Storage, Jobs, Settings, Login, Setup and Consent when their route is first opened. To do the same in your app, copy its `page()` helper; it is not `React.lazy`, whose Suspense fallback holds a page back for 300ms even when its chunk arrives in 10.

- [#256](https://github.com/AshikNesin/groot/pull/256) [`3b3f19a`](https://github.com/AshikNesin/groot/commit/3b3f19a4426778d204bb07adf9a95b6416362a2b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A file named `*.internal.ts` or `*.internal.tsx` is now private to its package. `scripts/check-kit-exports.ts` leaves it out of the public surface and needs no `exports` entry for it, and lint rule R19 fails an import of one by package name or from another package. A child project that already has a file with that suffix must import it by a relative path from inside the same package.

- [#252](https://github.com/AshikNesin/groot/pull/252) [`6ca4a5f`](https://github.com/AshikNesin/groot/commit/6ca4a5f65e22663111288d7a02cf185b3420a31d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The screens say less. A success toast is shown only when the result is out of sight (a saved setting, a new job, a purge count): a todo, file, passkey or key that appears, changes or leaves is its own message, and signing in or out no longer toasts. Helper lines that repeated a title are gone, buttons and dialog titles use sentence case with one name per action (`Add todo`, `New folder`, `Add job`, `Sign in`), and error toasts name what failed instead of `Error`. Todos show `1 of 3 done` in place of three pills and a status badge on each row. In Storage a file's name opens it, sizes align right, and folders are no longer tinted. Job counts of zero are not colored. Settings → Account lists the name and email once. The login page drops its dot grid, button arrows and `Welcome back`, and its default panel copy states what the starter holds. Fixes the garbled API keys description in Settings → MCP.

## 3.8.0

### Minor Changes

- [#245](https://github.com/AshikNesin/groot/pull/245) [`640ee53`](https://github.com/AshikNesin/groot/commit/640ee53730b39e80829165dbf337be1521341138) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `withFallback(models, ask)` in `@groot/ai` asks a list of models in order until one answers: the next is asked when a provider is out of credits, refuses the key, is rate limited, is down or cannot be reached. It returns the output, the model that gave it and the failures before it, or throws `ModelsFailedError` with each model's reason. `describeFailure` and `needsOwner` classify a single failure. A file a model cannot read now throws `UnreadableInputError`.

### Patch Changes

- [#247](https://github.com/AshikNesin/groot/pull/247) [`454c4af`](https://github.com/AshikNesin/groot/commit/454c4afa256f8e04b553f800b76cc70a2680ac74) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `getModelCapabilities` no longer calls every DeepSeek, GLM, Qwen, MiniMax and MiMo model text only. DeepSeek V4.1, GLM 5.3 Flash, MiniMax M3, MiMo 2.5 and 2.6 and the newer Qwen models read images, so an image for one of them is sent instead of refused. A test compares the rules with pi-ai's catalogs.

- [#248](https://github.com/AshikNesin/groot/pull/248) [`37e4da7`](https://github.com/AshikNesin/groot/commit/37e4da7231446985a936725df995d74f54b43525) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The rules `@groot/ai` keeps by model name are checked against pi-ai's catalogs. Kimi K2 before K2.5, `o3-mini`, `gpt-4`, `gpt-3.5` and `gpt-audio` are text only. `clampReasoningEffort` sends only a level the model lists: Kimi K3, DeepSeek V4.1 and GLM 5.3 take `low`, `high` and `max`, so `medium` becomes `low` and `xhigh` becomes `high`. MiniMax M3.1 and Qwen 4 have effort levels.

- [#251](https://github.com/AshikNesin/groot/pull/251) [`5011456`](https://github.com/AshikNesin/groot/commit/50114563d599333fdf60606195d5db7a51b2bb74) Thanks [@AshikNesin](https://github.com/AshikNesin)! - An `xhigh` or `max` reasoning effort now reaches the provider. pi-ai lowered both to `high` for a model it has no levels for, whatever `clampReasoningEffort` allowed. Kimi K3, DeepSeek V4.1, GLM 5.3 and MiniMax M3.1 take `max`; Qwen 3.8 and Qwen 4 take `xhigh`. DeepSeek V4 and GLM 5.2 take `xhigh` through ClinePass only, and Qwen 3.8 27B stops at `high`, because hosts disagree on the levels above it. The kit export check no longer fails now and then with `spawnSync tar EPIPE`.

## 3.7.0

### Minor Changes

- [#207](https://github.com/AshikNesin/groot/pull/207) [`760373e`](https://github.com/AshikNesin/groot/commit/760373e8521cff359a3218af9d77bb0e731fe034) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A failed action always tells the person.
  
  - `useUploadFiles`, `useDeleteFiles`, `useCreateFolder`, `useDeleteFolder` and `useRenameFile` (`@groot/shell/pages/storage/hooks/useStorage`) toast a failure; they showed nothing. Their signatures are unchanged and `mutateAsync` still rejects, so drop a failure toast of your own around them. They are deprecated in favour of `useStorageBrowser()` or `useAction`.
  - An upload that stored only some files names at most three of the others. `failedFiles[].error` in the upload response no longer carries the storage error, which could name a path on the server's disk; the server logs it instead.
  - While the browser is offline, the hooks above fail at once and say so. They used to wait and send the write on reconnect.
  - New lint rule R12: `pnpm check` fails on an import of `useMutation` or `MutationObserver` from `@tanstack/react-query`.
  
  To upgrade a child project: move each raw `useMutation` to `useAction` from `@groot/shell/lib/feedback`.

- [#195](https://github.com/AshikNesin/groot/pull/195) [`f813025`](https://github.com/AshikNesin/groot/commit/f813025cc74b5bd3d2fe9ed78f0c37fbaf1e90fb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/ai` takes over tiny-agents' provider layer, and `AIClient` is rebuilt on it. New: provider accounts and model rows (`buildProviders`, `createModelCatalog` with roles the app declares, extra provider kinds), a `tiny-ai-gateway` kind that sends `X-App-Name`, model discovery and endpoint detection at `@groot/ai/discovery`, and test calls. PDFs now reach Claude as `document` blocks on every route, `generateObject` forces the tool where the model allows it and reads JSON written as text, and a file the model cannot read is refused before sending.
  
  **Breaking:** `new AI({ provider, model, apiKey, baseUrl, headers })` becomes `new AI({ account, model, appName })`. Build the account with `gatewayAccount(env)` or `providerAccount({ kind, baseUrl, apiKey: () => key })`; no key is read from `process.env` any more. `resolveModel`, `@groot/ai/model`, `AnyModel` and the `provider`, `reasoning` and `input` options are gone (pass `model: { upstreamId, reasoning, imageInput }`), `raw()` returns `{ models, model, validateToolCall }`, and `registerFauxProvider` is replaced by `createFauxAI`. pi-ai is pinned to 1.6.0. `@groot/core`'s env gains the optional `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`.

- [#238](https://github.com/AshikNesin/groot/pull/238) [`44ee741`](https://github.com/AshikNesin/groot/commit/44ee7414614a9a301840ce5ee5deafc569fb12f9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - An app can use the tiny-ai-gateway on its tailnet with no configuration. `gatewayAccountOrTailnet(env, { appName, get })` from the new Node-only `@groot/ai/node` uses the gateway env names, else the keyless one it finds; `findTailnetGateway` is the search alone. `gatewayAccount` takes an `appName` that is sent as `X-App-Name` on every call of the account.

- [#211](https://github.com/AshikNesin/groot/pull/211) [`e792241`](https://github.com/AshikNesin/groot/commit/e792241d670f50d2b367dc5a44d800be37decf8d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - One contract per API slice, shared by the server and the client. `apiClient`
  and plain Hono routers still work, so nothing has to change.
  
  - `defineContract("/posts", { … })` from `@groot/core/contract` declares each
    endpoint's route, request schemas and response schema. `contractRoutes`
    (`@groot/core/contract-routes`) answers it, and `contractClient`
    (`@groot/shell/lib/contract-client`) calls it. A wrong path, a wrong body and
    a missing or renamed response field are type errors. The server parses each
    answer with its schema, and `z.object()` drops the fields it does not name.
    `z.custom<T>()` and `z.looseObject()` drop nothing: a `users` row returned
    through one sends its password hash. An answer that does not match is a `500`.
    Uploads (`form`), downloads and streams (`returns: bytes`) are covered. ADR
    0007 has the reasons.
  - Lint rule R14 fails a `*.schema.ts`, `wire-types.ts` or contract module that
    imports server code, because the browser bundles it. To upgrade a child
    project, move the Drizzle tables of any `*.schema.ts` of yours to a
    `schema.ts`.
  - The todos slice uses a contract and is the one to copy.

- [#213](https://github.com/AshikNesin/groot/pull/213) [`2bcf17a`](https://github.com/AshikNesin/groot/commit/2bcf17ac465e7783dc68c3535ffa5a919e1356fb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A write no longer trusts an earlier read that another request can outdate.
  
  - New `KvStore.update(key, change, ttlMs?)` changes a value based on its current one without losing a racing update. It throws if `change` returns `undefined` or a promise. `KvStore.has` is deprecated: decide with `take`, `add`, `update` or `claim`, and read with `get`.
  - Of two racing passkey sign-ins that send the same signature count, as a cloned authenticator does, one signs in. Both did.
  - A login that re-hashes an old password no longer overwrites a password changed meanwhile.
  - First-run setup inserts one account however many requests race. It used to insert each and delete the losers, and a request that stopped halfway left a second admin.
  - The loser of a race answers the right error: 409 "User with this email already exists" for one email created twice, 404 for one passkey deleted twice, and 404 for a file deleted while it is copied.
  - `enqueue` with a `singletonKey` queues the job when the holder of the key finishes meanwhile. It used to throw.
  - New lint rule R15: `pnpm check` fails when a function reads a table or kv key and then writes it, unless the write's `WHERE` checks more than the row's identity.
  
  To upgrade a child project: where R15 fires, put what the read checked in the write's `WHERE`, or add `onConflictDoNothing()` to an insert, and treat an empty `RETURNING` as "someone else got there first". Where the write does not depend on the read, disable the line with `// oxlint-disable-next-line repo/no-read-then-write -- <reason>`. "Writes that depend on a read" in `docs/guides/development.md` has the cases.

- [#214](https://github.com/AshikNesin/groot/pull/214) [`a92b05e`](https://github.com/AshikNesin/groot/commit/a92b05eb30a8f0d4eb4413d3cb5034469934a209) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Groot tests a sync before it releases one.
  
  - `pnpm verify:static` has a "Child project" gate. It generates a child project in a temp folder, upgrades it to the working tree with `groot:sync`, and runs the child's static gates and every synced test. In a child project the gate is skipped.
  - `tests/kit-consumers/**`, `tests/server/fixtures/**` and `tests/e2e/tsconfig.json` sync now. The synced gates and tests read them.
  - `knip.config.ts` replaces `knip.json` and syncs, so `pnpm check:dead` knows which synced files are used. In a child it does not report unused exports of your `tests/server/helpers.ts`.
  - `groot:sync` updates a file it did not sync before when your copy is one that groot once shipped. It used to report a conflict, or say nothing in a clone without `refs/groot/baseline`, such as CI. It lists each such file under "Old Copies". A copy with changes of your own stays, and is listed as a conflict, or as "Unconfirmed" where the sync cannot tell whether it is up to date.
  - The synced tests run the kit on an app of their own (`tests/server/api/kit-app.ts`), so they no longer need the todo demo or your app's routes. Tests of your own pages go in `tests/client-app`, which never syncs.
  - `groot:sync` writes an added dependency in sorted order in `package.json`. It went last, so `pnpm check` failed on the child's formatting after any sync that added one.
  - The "Rule table" gate is skipped in a child project. Every lint rule comes from groot, so your `AGENTS.md` need not list them.
  
  To upgrade a child project, sync twice, because the first sync still runs your old sync tool:
  
  1. Run `pnpm groot:sync` and commit, or merge the PR that `groot-sync.yml` opens. `pnpm typecheck` and `pnpm typecheck:kit` can fail at this point, on old copies of `tests/kit-consumers/consumer.tsx` and `tests/server/fixtures/passkey.ts`.
  2. Do the same again, or let the workflow open its next PR. It brings the paths that sync now, and both commands pass.
  3. If you added entries to `knip.json`, move them to `knip.config.ts`. Then delete `knip.json`: nothing reads it.
  
  Copies you did not change need nothing. If you changed one of these files, the second sync reports it as a conflict or as unconfirmed. Take groot's copy, then:
  
  - `tests/kit-consumers/consumer.tsx` and `tests/kit-consumers/tsconfig.json` compile the kit's public API. Put code of your own in a project that your `typecheck:app` script names.
  - `tests/server/checks/changesets-gate.test.ts`, `tests/server/checks/kit-exports.test.ts`, `tests/server/checks/typecheck-coverage.test.ts` and `tests/server/scripts/check-runtime-closure.test.ts` test groot's scripts. Move cases of your own to `tests/server/app`.
  
  If you keep a synced file at an older groot version on purpose, check the "Old Copies" that the second sync lists. It keeps a file when your git history has a newer groot version of it. It cannot know about a file that was old from your first commit, and replaces it. Restore such a file after the sync, and later syncs leave it alone.
  
  Your `tests/server/helpers.ts` stays yours. `tests/server/setup.ts` still needs `startWebApp` from `apps/web/src/server/app.ts` and `openDatabase` from `apps/web/src/server/db/node.ts`.

- [#220](https://github.com/AshikNesin/groot/pull/220) [`6d0475a`](https://github.com/AshikNesin/groot/commit/6d0475abce871f1b5a41f2d47988f532e1f604bc) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Auth (`/api/v1/auth`) and passkeys (`/api/v1/passkey`) have one contract each,
  `authContract` (`@groot/core/auth/auth.schema`) and `passkeyContract`
  (`@groot/core/passkey/passkey.schema`), which the server answers and the shell
  calls. The requests, the answers, the cookie, the rate limits and every export
  are the same as before, so nothing has to change, with two exceptions for code
  of your own:
  
  - `response` in `verifyRegistrationSchema` and `verifyAuthenticationSchema` has
    the WebAuthn library's type, and was `any`. It is still not checked at run
    time. Code that reads a field the library does not name stops compiling.
  - The API sends the fields that the two contracts name. If you added a public
    field to an account or a passkey in the kit's services, name it there too, or
    it is left out of the answer.

- [#219](https://github.com/AshikNesin/groot/pull/219) [`71d9754`](https://github.com/AshikNesin/groot/commit/71d975400c951e11dfff71b467c0c4dd9469f4a3) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The jobs API (`/api/v1/jobs`) has one contract, `jobsContract`
  (`@groot/jobs/server/wire-types`), which `jobRoutes` answers and `jobsApi`
  calls. Every export of `@groot/jobs` is still there, and the requests and the
  answers are the same as before, so nothing has to change, with five exceptions
  at the edges:
  
  - `jobsApi` calls with an empty id, `.` or `..` reject before a request is sent.
    An id or a schedule name with a slash is now encoded.
  - `jobsApi` calls reject with `NO_DATA` when a success has no data, where they
    used to resolve. The server always sends data, but a test that stubs one of
    them with an empty `204` has to answer as the server does, with
    `{ success: true, data: { success: true } }`.
  - `GET /jobs/stats` counts only the states in `@groot/jobs/lifecycle`. A row that
    your code wrote in another state used to add a count of its own.
  - The API sends the columns that `wire-types.ts` names. If you added a column to
    the kit's `jobs`, `job_schedules` or `job_logs` table, the typecheck fails
    there until you name it.
  - `z.infer<typeof createJobSchema>["data"]` is `JSONType`, and was `unknown`, in
    `scheduleJobSchema` too. Code that assigns an `unknown` to it stops compiling:
    parse the value, or cast it to `z.JSONType`.

- [#221](https://github.com/AshikNesin/groot/pull/221) [`bfec0d4`](https://github.com/AshikNesin/groot/commit/bfec0d4ec4b652b730aaffdc44d079275d90ec05) Thanks [@AshikNesin](https://github.com/AshikNesin)! - New lint rule R17: call an API through `contractClient(contract)`, never through
  `apiClient`. `apiClient.onUnauthorized` stays allowed, and so do tests.
  
  In a child project R17 is a warning, so `pnpm check` still passes. It prints one
  line for each place in your own code that uses `apiClient`. The next major
  of `groot` makes it an error. In groot itself it is an error now.
  
  To upgrade a child project:
  
  1. Before that major, move each slice that R17 names, in any order. Write its
     `defineContract()` in the slice's `*.schema.ts`, answer it with
     `contractRoutes()`, and replace each `apiClient` call with the function that
     `contractClient()` gives. `docs/features/todos.md` shows each step.
  2. A contract cannot send a request header of its own (a step-up token). Keep
     such a call on `apiClient`, under
     `// oxlint-disable-next-line repo/no-raw-api-client -- <why>`.
  
  If your todos slice, or one copied from it, has `createdAt: z.string()` in its
  response schema, make it and `updatedAt` `z.string().nullable()`. One row with a
  date that cannot be read otherwise makes the whole list a `500`. The server
  typecheck passes before you do, because the sync deletes
  `tests/server/api/todos.test.ts`, which tested groot's own todos. If you kept a
  copy of that test, change its `Json` type in the same commit, or the typecheck
  fails on it:
  
  ```ts
  type Json<T> = T extends Date ? string | null : T;
  ```
  
  When an answer does not match its contract, the `500` carries no cookie that the
  handler set, so a sign-in that fails this way leaves no session behind.
  
  - `POST /auth/logout` clears the session cookie with the attributes it was set
    with (`HttpOnly`, `SameSite`, and `Secure` in production).
  - `POST /passkey/login/verify` answers `400` when the credential id in `response`
    is missing or not text. It was a `500` or a `401`.

- [#217](https://github.com/AshikNesin/groot/pull/217) [`06d7139`](https://github.com/AshikNesin/groot/commit/06d71399eeadb8454391d5d25be5b4548c9c4691) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The settings API and the MCP account API (`/api/v1/settings`, `/api/v1/mcp`)
  each have one contract, `appSettingsContract` and `mcpAccountContract`, which
  the server answers and the shell calls. The requests, the answers and the
  routers' exports are the same as before, so nothing has to change.
  
  - `mcpAccountApi` (`@groot/shell/services/mcp`) calls the MCP account API, and
    `mcpService` is deprecated. Replace `mcpService.deleteKey(id)` with
    `mcpAccountApi.deleteKey({ params: { id } })`, `mcpService.createKey(input)`
    with `mcpAccountApi.createKey({ body: input })`, and
    `mcpService.decide(id, approve)` with
    `mcpAccountApi.decide({ params: { id }, body: { approve } })`.

- [#218](https://github.com/AshikNesin/groot/pull/218) [`73f30a7`](https://github.com/AshikNesin/groot/commit/73f30a71de7638e7c00da50cc7ee3bd1e27f69f4) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The storage API (`/api/v1/storage`) has one contract, `storageContract`
  (`@groot/core/storage/storage.schema`), which the server answers and
  `storageApi` calls. The requests, the answers, `storageRoutes` and `storageApi`
  are the same as before, so nothing has to change. Three calls that the server
  always refused, `storageApi.deleteFolder` with `""`, `"."` or `".."`, now reject
  before a request is sent.

- [#193](https://github.com/AshikNesin/groot/pull/193) [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fixes from tiny-agents: `Boom.upstreamFailed` (424) for a failed dependency, and the error handler answers 502/504 as 424, which Cloudflare's proxy passes through instead of replacing with its own page. `RP_ID` now defaults to `ORIGIN`'s hostname, so production needs only `ORIGIN`. Login accepts any non-empty password, so a short wrong one is "invalid credentials", not a length-policy error.

- [#222](https://github.com/AshikNesin/groot/pull/222) [`f5c18b6`](https://github.com/AshikNesin/groot/commit/f5c18b606804ccba8df56ba1d35042d838a80262) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A feature is one declaration. `defineFeature({ name, access, base, routes, jobs, tools })` from `@groot/core/feature` says who may call a slice and names its routes, jobs and MCP tools. `createApp({ features })` mounts each one behind the guard that its `access` names: `"public"`, `"session"` or `"admin"`. Leaving out `access` is a type error. A feature, a job or an MCP tool set (`defineTools()`) that no app lists stops the boot. ADR 0008 has the reasons.
  
  The kit's slices are features too: `authFeature`, `passkeyFeature`, `storageFeature`, `appSettingsFeature`, `mcpAccountFeature`, `mcpFeature()` and `jobsFeature`. Every route answers as before. `jobRoutes` is deprecated and works as before. `Contract["base"]` is now typed `` `/${string}` ``, which `defineContract` already asked for.
  
  Nothing has to move at once. `createApp({ routes })`, every router export and `registerJobs()` still work, alone or next to `features`. The new lint rule R18 reports `routes` in a `createApp()` call and a route mounted on the app it returns. In a child project it is a warning, so `pnpm check` still passes, and the next major of `groot` makes it an error. To upgrade a child project in one step, or feature by feature:
  
  1. In `app.ts`, list the kit features you mount: `const features = [authFeature, passkeyFeature, storageFeature, …]`. Each is next to its router, such as `@groot/core/storage/storage.feature`. Pass them as `createApp({ features: [...features, mcpFeature(features, createMcpServer)] })`. Drop `MCP_OPEN_CORS_PATHS` from `openCorsPaths`, because `mcpFeature` brings it, and drop the routers from `routes(app)`.
  2. Wrap each router of your own: `export const postsFeature = defineFeature({ name: "posts", access, base: "/posts", routes })`. A router on the guarded `api` sub-app is `"session"`, and one that also ran `requireAdmin` is `"admin"`. A router mounted on `app` itself is `"public"`, with a `path` from the root in place of `base` when it is outside `/api/v1`. Name its unguarded routes in `open`. The boot error lists them, so check that each one is meant to be open before you copy it.
  3. First give each job a `defineJob()` definition, as this release's notes on typed jobs say. Then list the definitions in the feature's `jobs`, and call `registerJobs(features.flatMap((feature) => feature.jobs))`.
  4. Turn `registerPostTools(server, caller)` into `export const postTools = defineTools("posts", (server, caller) => { … })`, set it as the feature's `tools`, and drop its call in `mcp/server.ts`.
  5. Keep a router that has not moved in `routes(app)`. It is mounted before the session guard, so it needs a guard of its own. While that guard covers `/api/v1`, a request to a feature checks the session twice.

- [#237](https://github.com/AshikNesin/groot/pull/237) [`98e4573`](https://github.com/AshikNesin/groot/commit/98e4573332dec3614d5c37482bfc45af96005da8) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A public feature names each of its routes that answers a signed-out caller: `defineFeature({ access: "public", open: ["POST /login"], … })`. Every other route of it needs `requireSession`, `requireAdmin` or `adminAuthMiddleware` before it. `createApp()` reads the route table, wildcards and patterns such as `/by/:tag{[a-z]+}` included. It does not boot when a route has no guard and no name in `open`, or when `open` names a route that is not open. So a feature made public by mistake fails the typecheck and every server test, in a child project too.
  
  - The boot also refuses two features with one name or one path, and a `base` or `path` that does not start with `/`.
  - `openRoutes(router)` from `@groot/core/open-routes` lists the routes of any router or app that have no guard before them. Use it in a test of your own app.
  - `tests/server/core/app-features.test.ts` also finds a feature that no file imports in `packages/<name>/src`, and in `.tsx`, `.mts` and `.cts` files. In a child project it leaves out the kit's packages, because you list only the kit features that you need.
  - R18 also reports `routes` in an options variable, a spread or a quoted key, and an app reached through a cast, an alias or a namespace import. Only a file named `entry.*` may answer `*`, because it serves the client. In a child project these are warnings, as the rest of R18 is.

- [#212](https://github.com/AshikNesin/groot/pull/212) [`96cebe4`](https://github.com/AshikNesin/groot/commit/96cebe4e7cd0f1b473640cdec93dc1e370890e22) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The kit export guard covers every kit package. `scripts/check-kit-exports.ts` lists each name of each module that a `@groot/*` package's `exports` map reaches, on the base and in the working tree, and fails when a name, a value or an entrypoint is gone, unless the base already marks it `@deprecated` and the branch adds a changeset that names the package `major`. It used to compare `@groot/ui` and `@groot/jobs` only. `scripts/kit-export-removals.json` is for an export that never shipped in a release, and every entry needs a `reason`. Removals are still checked in groot, not in a child project.
  
  The guard no longer reads `tests/kit-consumers/consumer.tsx`, so a new entrypoint needs no import there. A child project's copy of that directory does not sync. If "Typecheck coverage" names a kit file after a sync, set `"include": ["./consumer.tsx", "../../packages/*/src"]` in `tests/kit-consumers/tsconfig.json`; the imports that only listed entrypoints can then go.

- [#206](https://github.com/AshikNesin/groot/pull/206) [`5d756e8`](https://github.com/AshikNesin/groot/commit/5d756e8bc04604b118f2984b94361f33d677aeb5) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Two new static gates, and docs that link to the todo files instead of copying
  them.
  
  - `scripts/check-server-routes.ts` fails when `isServerRoute` and
    `run_worker_first` in `wrangler.jsonc` send different paths to the app. A
    child project's gate compares its own two files, and passes when it has only
    one of them.
  - `scripts/check-env-example.ts` fails when an `envSchema` key is missing from
    `.env.example`. A child that trimmed its template adds the keys back, commented
    or not, or lists `.env.example` in `additional_exclusions`.
  - `.env.example` has `OTEL_EXPORTER_OTLP_LOGS_PROTOCOL`.
  - The feature guides are checklists that point at the todo slice. The R8 lint
    messages name `@groot/core/database`, the one place to import `db` from.

- [#208](https://github.com/AshikNesin/groot/pull/208) [`40af159`](https://github.com/AshikNesin/groot/commit/40af15969531f6e4797b84d1c54a6938282c0f41) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `pnpm check` fails on a promise nobody awaits, a Drizzle statement included.
  
  - `no-floating-promises` (with `checkThenables`) and `no-misused-promises` are
    on, through Vite+'s type-aware lint. `pnpm check` takes a few seconds longer.
  - Type-aware linting also turns on other rules as warnings, such as
    `await-thenable` and `no-array-delete`. A warning does not fail the gate.
  - `Form` shows a "Something went wrong" toast when `onSubmit` rejects. It used
    to do nothing. If your `onSubmit` already toasts its own failure, catch the
    rejection or use `useAction`. Otherwise the person sees two toasts.
  - `useUploadFiles`, `useDeleteFiles`, `useCreateFolder`, `useDeleteFolder` and
    `useRenameFile` stay pending, and `mutateAsync` settles, only once the listing
    has refetched.
  
  Child projects: `pnpm check` may report existing code. Await or return the
  promise. Use `void` only for a call that reports its own failure, such as
  `useAction`'s `run`, React Query's `refetch` or `navigate`.

- [#239](https://github.com/AshikNesin/groot/pull/239) [`ef665c8`](https://github.com/AshikNesin/groot/commit/ef665c87f5a4949264f80de613622d6079ac2943) Thanks [@AshikNesin](https://github.com/AshikNesin)! - No credential is hardcoded in the repository or its development defaults.
  
  - Unset development `JWT_SECRET_KEY` and `ADMIN_AUTH_KEY` values are now
    generated randomly per process instead of fixed `dev-only-*` literals.
    Production still requires both to be set. Set them in `.env` for development
    sessions or admin API keys that survive a restart.
  - `scripts/seed.ts` seeds only the three todos; no demo account or password is
    created. On a fresh database `/login` sends you to `/setup` to create your
    first account.
  - The login page no longer prefills or displays demo credentials, and
    `.dev.vars.example` ships empty secret values with generation instructions.
  - The gitleaks gate also scans the whole working tree, so a credential that
    predates the pushed commit range or sits in an untracked file fails `pnpm
    verify`. Changelogs are allowlisted because the built-in generic-api-key rule
    false-positives on prose there.
  - E2E tests and the verify-groot harness create a fresh random-password admin
    through `/api/v1/auth/setup` instead of signing in with a committed demo
    account.

- [#193](https://github.com/AshikNesin/groot/pull/193) [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Logs can be exported to an OpenTelemetry collector over OTLP/HTTP, turned on by the standard `OTEL_EXPORTER_OTLP_(LOGS_)ENDPOINT` variables (`@groot/core/logger/otlp`, wired into the Node entry). The logger gains `addLogForwarder`, which ships every record the console gets to any other destination. See `docs/guides/log-export.md`.

- [#219](https://github.com/AshikNesin/groot/pull/219) [`71d9754`](https://github.com/AshikNesin/groot/commit/71d975400c951e11dfff71b467c0c4dd9469f4a3) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `parseInput(input, schema)` is exported from
  `@groot/core/utils/controller.utils`. It validates any input the way `parseBody`
  and `parseQuery` do, with the same `400`. In a handler of `contractRoutes`, use
  it for a route param that needs a schema, and name the param:
  `parseInput({ id: params.id }, schema)`. Renaming the param in the contract then
  fails the typecheck, which `parseParams(c, schema)` cannot do.

- [#216](https://github.com/AshikNesin/groot/pull/216) [`39c9c1c`](https://github.com/AshikNesin/groot/commit/39c9c1c5f2a9a3ba5d8b2203eeb6eda4df95671a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A page cannot show a failed or loading request as an empty one. Load data with `usePageQuery` and show it with `<QueryView>`, both from `@groot/shell/lib/query-view`. The query has no `data` to read, and the view requires a loading state, a `subject` that a failure names and, for a list, an empty state. A failure shows the server's message, or the offline sentence, with a Retry button. A failed refetch keeps the data on screen under a line that says so. When the app answers `403`, `404` or `410`, the failure replaces the data. With `neverStale`, any failure does.
  
  The Retry button of `ErrorState` is now `RetryButton` (`@groot/ui/empty-state`): when `onRetry` returns a promise, it is busy until the promise settles, ignores a second click and keeps the keyboard focus.
  
  Pages that showed nothing, or the wrong thing, on a failed request now say so: Configuration settings ("No settings yet"), the job counts (a skeleton forever), the scheduled jobs (no panel), the queue filter (no button), the job-type picker (an empty menu) and the todo counts ("0 total"). `JobDetail` and the app-connection page report "not found" only when the server says so. A request made while the browser is offline fails at once instead of loading until it is back. The form that adds a passkey now shows while the passkey list loads.
  
  **Breaking: hooks return the query, not its data.**
  
  | Hook                                                        | Was                                                                         | Now                                                                                                                                                 |
  | ----------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `useAppSettingsData()`                                      | `settings: AppSetting[]`, `isLoading`, `isError`, `get`                     | `settings` is a `PageQuery`; the other three are gone. For `get(key)`, use `list.find((s) => s.key === key)` on the list that `QueryView` hands you |
  | `useStorageFiles(folder)`                                   | React Query result                                                          | `PageQuery`                                                                                                                                         |
  | `useStorageBrowser()`                                       | `files`, `isLoading`, `loadError`, `selection`, `actions.removeSelection()` | `listing` (a `PageQuery`), `selectionIn(files)`, `selectionIn(files).remove()`                                                                      |
  | `useJobs()`                                                 | `jobs: Job[]`, `total`, `loading`, `error`                                  | `jobs` is a `PageQuery` of `{ jobs, total }`                                                                                                        |
  | `useJobDetail()`                                            | `job`, `logs`, `loading`, `error`                                           | `PageQuery` of `{ job, logs }`                                                                                                                      |
  | `useJobStats()`, `useScheduledJobs()`, `useAvailableJobs()` | React Query result, or `string[]`                                           | `PageQuery`                                                                                                                                         |
  
  `JobsTable` no longer takes `loading`, `error` and `onErrorRetry`: render it inside a `QueryView`.
  
  Upgrade a child project:
  
  1. New lint rule R16: `pnpm check` fails on an import of `useQuery`, `useQueries`, `useInfiniteQuery`, their suspense variants or a query observer from `@tanstack/react-query`. Expect one finding for each file that loads data: groot had 9 files with 13 queries. For each one:
     - replace `useQuery` with `usePageQuery` and return its result from your hook as it is;
     - replace the `isLoading` / `isError` / `length === 0` branches with `<QueryView query={…} subject="todos" loading={…} empty={…}>{(data) => …}</QueryView>`, one prop for each branch;
     - move anything computed from `data` into the children function, or into a component it renders.
  2. `pnpm typecheck` then names each option `usePageQuery` refuses. For `enabled`, move the call into a component that is rendered once the query can run. Drop `initialData`, and any `placeholderData` other than `keepPreviousData`.
  3. Set `neverStale` on data a person grants something on, such as a consent or a permission.
  4. An infinite query has no wrapper yet. Import `useInfiniteQuery` in its own statement, under `// oxlint-disable-next-line no-restricted-imports -- <why>`, and render its failed state yourself.

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** the sign-in, JWT and cookie names deprecated in core 2.2 are gone, and so is the `uploadPaths` option. Replace each:
  
  - `login(data)` (`@groot/core/auth/auth.service`): `startSession(c, await authenticate(data))`, with `authenticate` from the same module and `startSession` from `@groot/core/session`.
  - `createFirstUser(data)` (`@groot/core/auth/auth.service`): `startSession(c, await setupFirstUser(data))`, with `setupFirstUser` from the same module.
  - `verifyAuthentication({ response })` (`@groot/core/passkey/passkey.service`): `startSession(c, await authenticatePasskey({ response }))`, with `authenticatePasskey` from the same module.
  - `jwtAuthMiddleware` (`@groot/core/middlewares/jwt-auth.middleware`): `requireSession` from `@groot/core/session`.
  - `generateToken` (`@groot/core/utils/jwt.utils`): `signSessionToken` from `@groot/core/session/token`.
  - `verifyToken` (`@groot/core/utils/jwt.utils`): `verifySessionToken` from `@groot/core/session`.
  - `jwtExpiresInMs` (`@groot/core/utils/jwt.utils`): `sessionLifetimeMs` from `@groot/core/session/token`.
  - `setAuthCookie` (`@groot/core/utils/auth-cookie.utils`): `startSession` sets the cookie. Alone, `setSessionCookie` from `@groot/core/session/cookie`.
  - `clearAuthCookie` (`@groot/core/utils/auth-cookie.utils`): `endSession` from `@groot/core/session` clears it. Alone, `clearSessionCookie` from `@groot/core/session/cookie`.
  - `extractAuthToken` (`@groot/core/utils/auth-cookie.utils`): `requireSession` reads the token. Alone, `readSessionToken` from `@groot/core/session/cookie`.
  - `createApp({ uploadPaths })`: put `routeBodyLimit(bytes)` from `@groot/core/middlewares/body-limit.middleware` on the upload route.
  
  `startSession` returns the `{ token, user }` that the old sign-ins returned. With no request at hand, `issueSession(account)` from `@groot/core/session/token` returns it without setting a cookie. The `skip` argument of `defaultBodyLimit` is now deprecated.

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** the names deprecated in jobs 3.0 are gone. Replace each:
  
  - `clearJobHandlers()` (`@groot/jobs/server`): `jobRunner.reset()` from the same module.
  - `withJobToast(action, successDescription, fallback, onSuccess)` (`@groot/jobs/client/utils`): `useAction(action, { success, fallback, onSuccess })` from `@groot/shell/lib/feedback`, then call its `run()`.
  - `JobsQueryPatch` (`@groot/jobs/client/constants`): the setters of `useJobsFilter()` from `@groot/jobs/client/useJobsFilter`.

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** the names deprecated in shell 3.0 are gone. Replace each:
  
  - `useToastMutation(fn, { success, error, onSuccess })` (`@groot/shell/hooks/useToastMutation`): `useAction(fn, { success, errorTitle, fallback, onSuccess, invalidate })` from `@groot/shell/lib/feedback`. Its `run()` never rejects; check the `ok` of the result.
  - `useAppSettings()` (`@groot/shell/hooks/useAppSettings`): `useAppSettingsData()` from `@groot/shell/hooks/useAppSettingsData` for the settings, and `useSettingDraft(setting)` from `@groot/shell/hooks/useSettingDraft` for an editor.
  - `useStorageActions()` (`@groot/shell/pages/storage/hooks/useStorageActions`): `useStorageBrowser()` from `@groot/shell/pages/storage/hooks/useStorageBrowser`.
  - `handleDownload(filePath, name)` (same module): `actions.download(file)` of `useStorageBrowser()`. Alone, `downloadFile(filePath, name)` from `@groot/shell/pages/storage/hooks/useStorage`, which rejects instead of toasting.
  - `handleView(filePath)` (same module): `actions.view(file)` of `useStorageBrowser()`. Alone, `viewFile(filePath)` from `@groot/shell/pages/storage/hooks/useStorage`, which rejects instead of toasting.
  - `ThemeMenu` (`@groot/shell/components/Layout`): the theme picker is in Settings › Appearance and in ⌘K. For a menu of your own, use `useTheme()` and `THEME_OPTIONS` from `@groot/shell/lib/theme`.
  
  Import the type `AppSetting` from `@groot/shell/hooks/useAppSettingsData`. The old path still works, and is deprecated.

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** `@groot/ui/command`, deprecated in ui 1.3, is gone, and its ten names also leave the root `@groot/ui`. They are replaced by the command menu, from `@groot/ui/command-menu`, which takes its rows as data:
  
  - `Command`: `CommandMenu`, with the rows in `items`.
  - `CommandDialog`: `CommandMenuDialog` around a `CommandMenu`.
  - `CommandInput`: `CommandMenuInput`.
  - `CommandList`: `CommandMenuList`.
  - `CommandEmpty`: `CommandMenuEmpty`.
  - `CommandGroup`: the `group` of an item.
  - `CommandItem`: an entry of `items`, with `onSelect`. For a row of your own, `CommandMenuItem` in the list's `renderItem`.
  - `CommandShortcut`: the `shortcut` of an item, such as `"mod+p"`.
  - `CommandSeparator`: nothing. Groups are set apart by their headings.
  - `CommandFooter`: `CommandMenuFooter`.
  
  A searchable picker in a form is `SearchSelect` from `@groot/ui/search-select`, which looks and works as before.

- [#205](https://github.com/AshikNesin/groot/pull/205) [`5cadb34`](https://github.com/AshikNesin/groot/commit/5cadb341ecf3a9f511ac3592427d5bbced46bc4b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Server code that also runs on Workers can no longer use transactions or Node modules by mistake.
  
  **Breaking:** `Database`, the type of `db`, no longer has a callable `transaction()`, because D1 has none. Calling it is a type error that names the alternatives. Lint rules R2 (no `node:` imports) and R7 (no transactions) now cover all of `packages/` and `apps/web/src/server/`. Before, R2 covered only `packages/core/src` and R7 only `packages/*/src`.
  
  To upgrade:
  
  - An app that runs on Workers replaces each `db.transaction()` with one statement, a compare-and-set update or an idempotent retry, and moves `node:` imports to `apps/web/src/server/db/node.ts` or `entry.node.ts`.
  - An app that runs only on Node deletes `apps/web/src/server/entry.worker.ts`, which lifts R2 and R7 from its server code, and calls the new `nodeDb()` from `@groot/core/database/node` where it called `db.transaction()`.
  - A package of your own under `packages/` that imports `node:` modules fails R2, even in an app that runs only on Node. Add it to `NODE_FILES` in `scripts/lint/boundaries.ts` as `packages/<name>/**`, or move the code to `apps/web/src/server/`.
  - A helper that takes `db` as drizzle's `BaseSQLiteDatabase` takes `Database` instead.
  
  Some transactions still compile and pass lint, and then fail on D1: one through `db as any`, `db as BaseSQLiteDatabase<...>` or a cast that reaches `$client`, and a raw ``db.run(sql`BEGIN`)``.

- [#218](https://github.com/AshikNesin/groot/pull/218) [`73f30a7`](https://github.com/AshikNesin/groot/commit/73f30a71de7638e7c00da50cc7ee3bd1e27f69f4) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The settings API answers with only what `AppSetting` declares. This matters only
  for a row that your code wrote to the `APP_SETTING` kv namespace without
  `@groot/core/settings/app-settings.service`:
  
  - A field that `AppSetting` does not declare is left out of the responses.
  - A row that is not an object (a bare string, number or list), or whose
    `metadata` is not `{ description?: string, updatedAt: string }`, is left out of
    `GET /settings` and of the service's `getAll()`, which log an error with its
    key. `GET /settings/:key` answers `500` for it, and `get()` throws for a row
    that is not an object. Save the row again with `upsert()`. A row with no
    `metadata` is still listed.

- [#210](https://github.com/AshikNesin/groot/pull/210) [`d7e560b`](https://github.com/AshikNesin/groot/commit/d7e560bc19f9014a177080c4ce7539dcd7a6bec0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A job has one definition, `defineJob(name, schema, handler)`, which holds its name, the Zod schema of its payload and its handler. Queue it with `definition.enqueue(data)` or `definition.schedule(data, cron)`, both typed from the schema. List every definition in one `registerJobs([...])` call at boot. It throws when a loaded definition is missing, and `tests/server/jobs/registration.test.ts` finds one in a file the app never imports.
  
  **Breaking: the jobs API checks what it queues.** `POST /api/v1/jobs` and `POST /api/v1/jobs/schedule` answer `400` `JOB_NOT_REGISTERED` for a name the process did not register. Such a job used to get a `201` and wait forever. They answer `400` `JOB_PAYLOAD_INVALID` for `data` the job's schema refuses. In a process that registers jobs, retry, resume and rerun give the same two answers for the job's name and its stored payload. The dashboard's bulk re-run shows how many jobs were refused and the first reason.
  
  The worker parses the stored payload with the same schema before it calls the handler. A row that does not parse, such as one queued by an older release, is `failed` on its first run, without retries, with an error that names the field. A saved schedule whose stored payload does not parse queues a job that fails on every fire, until you replace the schedule.
  
  `addJob`, `scheduleJob` and `registerJobHandler` are deprecated. They work as before, and a job registered with `registerJobHandler` has no schema, so its payload is not checked.
  
  Upgrade a child project:
  
  1. In each `<feature>.jobs.ts`, replace `registerJobHandler(name, handler)` with `defineJob(name, schema, handler)`. A missing payload is parsed as `{}`. Give a field that was optional a `.default()` or `.optional()`, so rows and schedules without it still parse. Neither accepts a stored `null` or a string such as `"30"` for a number, and `z.strictObject()` refuses an extra field. Check the `data` in your `jobs` and `job_schedules` tables, widen the schema where needed, and replace a schedule it refuses.
  2. In `startWebApp()`, call `registerJobs([...])` once with every definition.
  3. Replace `addJob(name, data)` with `definition.enqueue(data)`, and `scheduleJob(name, data, cron)` with `definition.schedule(data, cron)`. The new lint rule R13 refuses the three old functions outside `packages/jobs` and `tests/`.
  4. A process that serves the jobs API must register every job, even one that another process runs.

- [#193](https://github.com/AshikNesin/groot/pull/193) [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - UI improvements from tiny-agents:
  
  - Browser Back closes an open dialog or command menu instead of leaving the page (`useBackToClose` in `@groot/ui/use-back-to-close`; `Dialog` takes `closeOnBack={false}` to opt out).
  - `ErrorState` takes `onRetry` for a Retry button; the Storage page shows "Couldn't load files" with Retry instead of an empty folder when the listing fails.
  - `DialogFooter` takes `start` for secondary actions on its left edge; the job dialogs keep Cancel and Save pinned in the footer while their body scrolls.
  - The command menu leads with "Best matches" (labels that start with the query) while typing.
  - Focus rings are solid (`ring-2 ring-ring`) so they meet 3:1 contrast, and `Loading…` has one spelling; `pnpm check:tokens` enforces both.
  - Dropdown menus are as wide as their items, not their trigger.
  - Concurrent `checkAuth()` calls share one `/auth/me` request.

- [#209](https://github.com/AshikNesin/groot/pull/209) [`e968303`](https://github.com/AshikNesin/groot/commit/e9683035c376a1c16b0157566914e4e667689c37) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `pnpm verify` runs every check the Tests workflow runs, on the working tree with its uncommitted and untracked files, and the workflow runs only `pnpm verify`. New in it: the gitleaks scan, the production build, the runtime dependency closure, the Workers dry run and `pnpm check:boot`, which boots the build with only production dependencies installed. A child project with its own copy of `test.yml` or its own `verify` script replaces its check steps with one `pnpm verify` step and sets `verify` to `node scripts/gates.mjs`; `pnpm check:coverage` names what is left to change. A child project whose server requires more production variables than groot's lists them in its own `check:boot` script, as in `node scripts/check-pruned-boot.mjs BILLING_URL=https://billing.test`. `pnpm verify` replaces `dist`. Outside CI it skips the gitleaks scan, and says so, when gitleaks cannot be downloaded. A server test now has 60 s to finish instead of 5 s, so the suite also passes on a loaded machine.

### Patch Changes

- [#199](https://github.com/AshikNesin/groot/pull/199) [`5ca3a4a`](https://github.com/AshikNesin/groot/commit/5ca3a4a9dbb060bd18b3fcc60efa71eefedb9c6c) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A GPT model that tiny-ai-gateway lists under another provider's name (`reseller/gpt-5.4-mini`) is sent `max_completion_tokens`. It was sent `max_tokens`, which OpenAI answers with a 400.

- [#197](https://github.com/AshikNesin/groot/pull/197) [`cd8c9c3`](https://github.com/AshikNesin/groot/commit/cd8c9c35d6a91434a8070de60deb171babf4f82a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `generateObject` keeps the JSON parse error as the `cause` when a model answers in text that is not JSON.

- [#198](https://github.com/AshikNesin/groot/pull/198) [`8a7d35e`](https://github.com/AshikNesin/groot/commit/8a7d35e36494dbe5e9f014a16e84f408c76567d0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/ai` is marked free of side effects, so an app that never uses `AIClient` or embeddings no longer bundles the OpenAI SDK (1.1 MB in tiny-agents' server).

- [#202](https://github.com/AshikNesin/groot/pull/202) [`2367dbb`](https://github.com/AshikNesin/groot/commit/2367dbb2975c05b298659efa2823c4faa8410194) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fixes found while syncing a child project.
  
  - `SearchSelect` takes an `id`, so a `<label htmlFor>` can name its trigger.
  - `check:action-pinning` also checks actions in a sub-path of their repo
    (`gradle/actions/setup-gradle@v4`), which it skipped.
  - The synced setup tests no longer call the jobs API, which not every child
    project mounts.
  - The comments on `CORS_ALLOWED_ORIGINS` and the docs on `logout()` match what
    the code does.

- [#234](https://github.com/AshikNesin/groot/pull/234) [`d3a7d6d`](https://github.com/AshikNesin/groot/commit/d3a7d6d8eefb2edbe3f38bbc1284c600a71c10a5) Thanks [@AshikNesin](https://github.com/AshikNesin)! - - A job, schedule or job log whose `data` or `output` is not valid JSON reads as
    the text it holds. One such row made the jobs list a `500` and, once due, stopped
    the whole queue. A job with a schema now fails alone on such a row. A handler
    from `registerJobHandler()` gets the text. There is no migration.
  - R17 also reports `apiClient` when it is destructured or passed on from
    `import * as api`, named with a string, loaded with `import()`, or re-exported
    with `export *`. In a child project these are warnings, as the rest of R17 is.
  
  If you copied the todos slice, make two changes in your copy:
  
  1. In its `*.mcp.ts`, send dates with `toJSON()`, not `toISOString()`. One row with
     a date that cannot be read otherwise fails the whole list tool.
  2. In its `*.schema.ts`, add a `.refine()` to the update schema that asks for at
     least one field. A `PUT` with `{}` is otherwise a `500`.

- [#196](https://github.com/AshikNesin/groot/pull/196) [`66553c2`](https://github.com/AshikNesin/groot/commit/66553c2722042f22a6fbc4316daaf66082e1ccc9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A PDF for a GPT model is refused before it is sent instead of coming back as a bare 400: `getModelCapabilities` reports images only for GPT models, and `AIClient` sends a document over Chat Completions only to Gemini or where the app's `capabilityRules` allow it. The server tests also clear `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`, so a gateway in the shell is never called.

- [#203](https://github.com/AshikNesin/groot/pull/203) [`ae56f6f`](https://github.com/AshikNesin/groot/commit/ae56f6fd4faea3eff391c835d8e6a71f4d662290) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `PageLayout`'s `actions` wrap onto more rows on narrow screens. With several buttons they ran off the right edge of a phone, out of reach.

- [#235](https://github.com/AshikNesin/groot/pull/235) [`0ab24f4`](https://github.com/AshikNesin/groot/commit/0ab24f4085912d78e8bb755cd70be3bf60382c82) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `groot:sync`, `groot:upstream` and `groot:resolve` know which files the last sync covered.
  
  - `groot:sync` records the patterns it ran in `last_sync.rules` of `.groot/boilerplate-sync.json`. When the patterns or your `additional_exclusions` change, it examines only the paths that are new to them. A file that you keep at an older groot version on purpose stays as it is.
  - `groot:upstream` no longer offers a file that is identical to a version groot shipped, nor one that the last sync did not cover.
  - `groot:resolve` shows both sides of a file that had no common version. It could take the file for resolved and drop groot's changes.
  - A checkout with `core.autocrlf=true` no longer turns every file into a local change.
  - `pnpm typecheck` covers `.groot/` and `scripts/`. A type error in a script of your own now fails it. Your `scripts/seed.ts` is covered only through a file that imports it, as `tests/e2e/global-setup.ts` does.

- [#244](https://github.com/AshikNesin/groot/pull/244) [`2ba972a`](https://github.com/AshikNesin/groot/commit/2ba972a54707e66a8e34a5c185e26385789a6d35) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Upgrade Vite+ from 1.5.0 to 1.12.0 (Vite 8.4.5, Rolldown 1.5.1, Oxlint 1.99, Oxfmt 0.84, Vitest 5.1.2, tsrs 7.1). Type-aware lint now runs on tsrs, and `pnpm typecheck` uses `tsrs --fast` instead of `tsc`. Storage and query helpers await action results directly, and the fluid shape transition still forces a layout read before it animates.

## 3.6.0

### Minor Changes

- [#188](https://github.com/AshikNesin/groot/pull/188) [`1dfb13a`](https://github.com/AshikNesin/groot/commit/1dfb13aa5f8d6d8af7e5178754e7b1969a652c65) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): upgrade Hono 4.13 to 5.0
  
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

- [#181](https://github.com/AshikNesin/groot/pull/181) [`63e6b2c`](https://github.com/AshikNesin/groot/commit/63e6b2ca5bf6b38abe3996e84e52cfa9817e48d3) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(core, shell): a remote MCP server out of the box, with OAuth 2.1 and API keys
  
  Every app now serves the Model Context Protocol at `/mcp` over Streamable HTTP
  (the 2026-07-28 revision: no sessions, `server/discover`), with 2025-era
  clients served statelessly unless `config.mcp.legacyClients` is off. There is
  no HTTP+SSE transport. `createMcpRoutes({ server })` in
  `@groot/core/mcp/mcp.routes` mounts it; the app registers tools in
  `apps/web/src/server/mcp/server.ts` (todo tools and `whoami` ship as examples).
  
  Clients sign in through a built-in OAuth 2.1 authorization server (PKCE S256,
  Client ID Metadata Documents, dynamic client registration, RFC 8707
  resources, RFC 9207 `iss`, rotating refresh tokens, revocation, RFC 9728 and
  RFC 8414 discovery) with a consent page at `/connect`, or with an API key
  (`Authorization: Bearer groot_sk_…`). Settings gains an MCP section: the
  endpoint URL, API keys, and connected apps. New tables `api_keys`,
  `oauth_clients` and `oauth_grants` come with migration `0008`. Workers route
  `/mcp`, `/oauth/*` and `/.well-known/*` to the Worker (`run_worker_first`).

- [#183](https://github.com/AshikNesin/groot/pull/183) [`e043e05`](https://github.com/AshikNesin/groot/commit/e043e051dc111145eec037d4277422c963a07680) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(core, shell): download a storage folder as a streamed ZIP
  
  `GET /api/v1/storage/folders/download?folderPath=docs/` returns the folder
  (sub-folders and empty folders included) as a ZIP, or the whole bucket when
  `folderPath` is omitted. The archive is streamed: each file is opened when the
  archive reaches it and copied through chunk by chunk, so memory holds one
  chunk, not the folder, on Node and Workers alike. Entries are stored, not
  deflated (no CPU cost), so `Content-Length` is exact and browsers show
  progress. Classic ZIP limits apply: 65,535 entries and 4 GiB (`413` past them).
  
  `StorageAdapter` gains an optional `stream(key)`, implemented by all three
  adapters; `openStream(adapter, key)` falls back to `get` for an adapter
  without it, so custom adapters keep working unchanged. Folder rows in the
  storage page gain a "Download" action that lets the browser stream the ZIP
  straight to disk. `buildUrl` is now exported from `@groot/shell/lib/api`.

### Patch Changes

- [#186](https://github.com/AshikNesin/groot/pull/186) [`609680b`](https://github.com/AshikNesin/groot/commit/609680b7c83a59ba6005a03814a8aee961592f51) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(shell): save the folder ZIP from a blob
  
  After checking the response, the storage page still handed the folder ZIP
  URL to the browser to download, and in some browsers that did nothing.
  `downloadFolder()` now reads the archive from the one request it makes and
  saves it through a blob URL, as `downloadFile()` does, with a "Downloaded"
  toast; errors still reject. `storageApi.folderZip()` is new. Blob URLs are
  revoked after a delay instead of at once. Removes `apiClient.getResponse()`,
  added in the previous patch and now unused.

- [#185](https://github.com/AshikNesin/groot/pull/185) [`ef0bba7`](https://github.com/AshikNesin/groot/commit/ef0bba79796684a570f919f6ee6dca5b0762685b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(shell): folder ZIP download reports server errors
  
  The storage page handed the folder ZIP URL straight to the browser through a
  link, so an error response (404, a 429 from the storage rate limiter, a 500)
  was saved as `download.json` with no message on the page. `downloadFolder()`
  now requests the ZIP first: on an error it rejects with the `ApiError`, shown
  as a "Download failed" toast, and saves nothing; on success it cancels that
  read and hands the URL to the browser, which still streams the archive to
  disk. `downloadFolder()` now returns a promise. `apiClient.getResponse()` is
  new: a GET whose body the caller reads or cancels.

## 3.5.0

### Minor Changes

- [`79ccaca`](https://github.com/AshikNesin/groot/commit/79ccaca0fc84d56eae4bdfd01e4a617ad99ec7e9) Thanks [@claude](https://github.com/claude)! - feat(ui)!: move every UI primitive onto Base UI and drop Radix
  
  `@groot/ui` and the vendored Fluid components now run on `@base-ui/react`
  (ADR 0005). Composition uses `render` instead of `asChild`; run
  `pnpm exec tsx scripts/codemods/as-child-to-render.ts --tags=DialogTrigger,Button,…`
  over app code after syncing. `TooltipProvider` takes `delay` instead of
  `delayDuration`, and styles key off Base UI's `data-open`, `data-checked`,
  `data-active` and `--anchor-width` instead of `data-state` and `--radix-*`.
  `@groot/ui` adds `switch`, `collapsible`, `toggle-group`, `search-select`,
  `item` and `context-menu`. Lint R10 keeps primitive imports inside
  `packages/ui`. `FormField` types its child input instead of casting to `any`,
  and hotkeys see the real target inside shadow DOM.

### Patch Changes

- [`cdedcb9`](https://github.com/AshikNesin/groot/commit/cdedcb9e397c9001580936a1ba97701152b42d22) Thanks [@claude](https://github.com/claude)! - fix(core, jobs): quieter error logs, a worded passkey race, capped job logs
  
  The error handler logs 4xx errors without a stack, and the session guard's
  401 at debug (`isSessionInvalid()` in `@groot/core/session`). Registering a
  passkey is one insert on the credential's unique index, so a second or racing
  registration of the same credential gets "This passkey is already registered".
  `GET /jobs/:jobId/logs` returns at most 500 lines and takes `?limit=` up to
  that. A route's `routeBodyLimit` `onError` wording holds when an overlapping
  route without a limit makes the app's default keep a ceiling.

- [`5f7e28f`](https://github.com/AshikNesin/groot/commit/5f7e28f8f0eb5f84d0013f9724a93ad1a420eca4) Thanks [@claude](https://github.com/claude)! - fix(shell): report a failed sign-out, and show unknown storage dates as "-"
  
  Signing out still ends the local session when the server call fails, but
  `logout()` now rejects on a network error or 5xx (a 4xx still resolves), and
  `useSignOut` shows a "Sign out failed" toast, since the server session may
  still be active. `FileInfo.lastModified` is `string | null`: folders, and
  files whose adapter gives no mtime, are `null` instead of the 1970 epoch, and
  the storage page shows "-" for them. The storage page hides its folder trail
  at the root. Login and Setup validate with `loginSchema` and
  `createUserSchema` from `@groot/core/auth/auth.schema` instead of copies. The
  migrations guide notes two SQLite table-rebuild traps, and
  `check-design-tokens` resolves the repo root with `fileURLToPath`.

## 3.4.0

### Minor Changes

- [#178](https://github.com/AshikNesin/groot/pull/178) [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The jobs API (`/api/v1/jobs`) is admin-only. Its own comment called it an admin
  API, but it only required a session, so any signed-in user could create jobs
  with arbitrary payloads, overwrite schedules and purge the queue. Every route
  now answers `403` to a session that is not an admin.
  
  Users gain an `isAdmin` column. It is read from the database row on every
  request, never from the session token, so promoting or demoting an account
  takes effect at once. `requireAdmin` (`@groot/core/session`) is the guard, and
  `jobRoutes` applies it itself, so any app that mounts it is covered.
  
  - The first account (first-run setup) is an admin. On an existing install the
    migration promotes the lowest-id account, so someone can still open the
    dashboard after upgrading.
  - `SessionUser` and `/auth/me` include `isAdmin`.
  - A `NavDestination` can be `adminOnly`: `useShellConfig()` hides it from
    non-admins in the sidebar, the account menu and ⌘K, and
    `<ProtectedRoute adminOnly>` keeps them off the page. The Jobs page is marked
    this way in the app.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Defaults that failed open now fail closed.
  
  - **`ADMIN_AUTH_KEY` must be at least 32 characters in production**, the same
    floor as `JWT_SECRET_KEY`. It is the only guard on user management and could
    be a single character. The admin routes are rate limited too
    (`config.rateLimits.admin`, 10 per 15 minutes; `ADMIN_RATE_LIMITER` on
    Workers), with their own budget so it cannot lock a person out of login.
  - **An empty `CORS_ALLOWED_ORIGINS` allows only the app's own `ORIGIN`**, where
    it used to reflect whichever origin asked. A separate frontend on another
    origin must now list it, as the docs already described.
  - **A crash no longer sends its message and stack to the client unless
    `NODE_ENV` is explicitly `development`.** It defaulted to development when
    unset, so a deployment that forgot the variable leaked stack traces.
  - A client-supplied `X-Request-Id` is used only if it is a short token of
    letters, digits, `-` and `_`; anything else (ANSI escapes, spaces, very long
    strings) is replaced by a fresh id. It goes into logs and back as a response
    header.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`66f6efb`](https://github.com/AshikNesin/groot/commit/66f6efb5c9af1c643025dc566ff5fc8e67037713) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Logout ends every session of the account, not only the cookie in the browser
  that asked. Users gain a `tokenVersion`, a session token carries the value it
  was minted with, and `requireSession` refuses a token from an older one. So a
  stolen bearer token stops working when its owner logs out, where before it
  stayed valid for up to 30 days and nothing could revoke it.
  
  A token minted before this change carries no version and counts as
  generation 0, as existing rows do, so upgrading signs nobody out. Existing
  tokens keep working until their account logs out.
  
  `endSession()` is now async; the logout route awaits it. Every sign-in mints
  its token for the account's current generation, the deprecated service-level
  ones included, so none hands out a token that logout has superseded.

### Patch Changes

- [#177](https://github.com/AshikNesin/groot/pull/177) [`ec99182`](https://github.com/AshikNesin/groot/commit/ec991820df98d57d03fe6a67264f5af4c08c09a0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `pnpm dev` no longer needs portless. It serves plain `http://localhost:3000` on
  a fresh clone with nothing installed globally. The named HTTPS URL
  (`https://groot.localhost`) moved to the opt-in `pnpm dev:portless`, and
  `pnpm groot:setup` no longer offers to install portless.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`6e7031e`](https://github.com/AshikNesin/groot/commit/6e7031e8f1c7fc1e4de0a7ad2335553000ec78d6) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Documentation only. The docs now describe the code as it is after the fixes in
  this release, and state two limits that were left as they are:
  
  - Storage is one shared namespace, not per user: every signed-in user can
    read, overwrite and delete every file. `docs/features/storage.md` says so,
    and how to scope it for a multi-user app.
  - A Workers `ratelimits` binding cannot express the app's 15-minute windows
    (its `period` must be 10 or 60 seconds), and its limit is per location and
    approximate. `wrangler.jsonc` ships none, and
    "Rate limits on Workers" in the deploy guide sets out the trade-off.
  
  Also corrected: `ADMIN_AUTH_KEY` needs 32 characters in production, an empty
  `CORS_ALLOWED_ORIGINS` allows only the app's own origin, `SessionUser` has
  `isAdmin`, the jobs API is admin-only with bounded options, and `embed()`
  follows `baseUrl`.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`1878331`](https://github.com/AshikNesin/groot/commit/18783311de09f0ce3e75e0698254db6ec93b66a3) Thanks [@AshikNesin](https://github.com/AshikNesin)! - GitHub Actions are pinned to commit SHAs everywhere. `test.yml` and
  `react-doctor.yml` used `actions/checkout@v5`, and `test.yml` and
  `groot-sync.yml` used `pnpm/action-setup@v4`, `actions/setup-node@v5` and
  `peter-evans/create-pull-request@v6`, while the other workflows pinned to
  SHAs: a moved tag would have run unreviewed code with the workflows' write
  tokens. `pnpm check:action-pinning` (a static gate) fails a workflow that uses
  a tag or a branch again.
  
  The merged-branch cleanup now runs `scripts/delete-merged-branches.sh`
  (tested in `tests/server/checks/delete-merged-branches.test.ts`) instead of
  an inline loop:
  
  - It passes `--` to `git push --delete`. A branch may be named `-lead` (a
    push creates it), and git read that as an option, printed its usage and
    deleted nothing.
  - It exits non-zero when it cannot tell the default branch. On an empty
    repository `git remote show` answers `(unknown)`, which the loop took for a
    branch name. The step runs with `shell: bash` so that failure is not
    swallowed by its `tee` pipeline.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`841f666`](https://github.com/AshikNesin/groot/commit/841f66637d9447ecac2574c060af5ffea457eb16) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `pnpm check:pnpm-policy` parses `pnpm-workspace.yaml` as YAML instead of
  scanning lines, so it reads the `trustPolicyExclude` list however it is
  written. The scanner read only `- item` lines under the key, so
  `trustPolicyExclude: ["semver"]` passed with nothing checked. A bare name
  exempts every release of a package, and pnpm accepts one in that list.
  
  An exclude must now be a full `major.minor.patch` (with an optional
  prerelease or build). pnpm already refuses a range there, so those forms
  broke the install; the guard now fails them too, naming the entry. A file
  that is not valid YAML fails the check instead of passing it.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`247dc9a`](https://github.com/AshikNesin/groot/commit/247dc9a9213821e9201c4baf918a6c78efe710a1) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Read this before upgrading to 3.4.** Two things change for an existing
  install, and one of them stops the app from starting:
  
  - **`ADMIN_AUTH_KEY` must be at least 32 characters in production**, the same
    floor as `JWT_SECRET_KEY`. Set a longer one before you start the new
    version, or it refuses to boot. Development and test are unaffected.
  - **There are admins now.** The jobs dashboard and its API answer only an admin.
    The migration makes the account with the lowest id an admin, so someone can
    still open the dashboard after upgrading. Accounts created through first-run
    setup or `pnpm db:seed` are admins from the start.
  
    Accounts created any other way are not admins, and there is no page to
    promote one yet. Until there is, set `is_admin` on the user's row.
  
  Also: this release adds five database migrations. They apply on boot as usual,
  and nobody is signed out by them. A `CORS_ALLOWED_ORIGINS` that was left empty
  now allows only the app's own `ORIGIN`; a frontend on another origin has to be
  listed.

## 3.3.0

### Minor Changes

- [#171](https://github.com/AshikNesin/groot/pull/171) [`3717cbe`](https://github.com/AshikNesin/groot/commit/3717cbe2237c3fe2c980496561dd31dbf42a5668) Thanks [@emeeran](https://github.com/emeeran)! - fix: tighten the implicit state machines in auth, passkeys, jobs and todos
  
  - core: deleting a passkey is one compare-and-set statement, so two
    concurrent deletes can no longer remove a user's last passkey. Passkey
    challenges record what they were issued for: a sign-in challenge no longer
    verifies a registration, and a registration challenge verifies only for the
    user it was issued to.
  - jobs: every move back to `created` clears `startedAt` and `completedAt`, so a
    resumed job no longer shows a start time. Every job delete goes through
    `deleteJobsWhere`, which drops the job's logs with it. `stop()` drops a
    re-run the in-flight tick asked for.
  - shell: `selectAuthStatus(state)` reads the session as one value (`unknown`,
    `signedOut`, `signedIn`). A failed sign-in no longer signs a signed-in user
    out locally, a `checkAuth()` answer that arrives after a sign-in is dropped,
    and `/login` waits for the setup check instead of flashing its form.
  - web: todos gain `completedAt` (migration `0002_todo_completed_at` backfills
    it from `updatedAt`), and `todo-cleanup` ages done todos by it, so editing a
    done todo no longer restarts its cleanup clock.
    A `PUT /todos/:id` that leaves out `completed` no longer reopens a done
    todo: `updateTodoSchema` stopped inheriting `completed`'s default.

### Patch Changes

- [#170](https://github.com/AshikNesin/groot/pull/170) [`a3d212c`](https://github.com/AshikNesin/groot/commit/a3d212c02396acd2e79262c1d3cb6e731ab2e75e) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(checks): the changeset gate in a child project covers only its own paths
  
  `pnpm check:changesets` in a child (a repo whose `.groot/boilerplate-sync.json`
  names another boilerplate) no longer asks for changesets for synced
  `packages/**` and `.groot/**`: groot versions those. A sync branch passed only
  with a `.no-release/` reason before. The child's `apps/web/drizzle` is still
  covered.

- [#169](https://github.com/AshikNesin/groot/pull/169) [`8dbb56e`](https://github.com/AshikNesin/groot/commit/8dbb56e06bd61eadc25c6e208d827af288263a83) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(checks): static gates a child project can pass
  
  - **Doc references** skip the docs a child syncs from groot (`docs/**`,
    `.agents/skills/**` outside its `additional_exclusions`): they describe
    groot's tree and are checked here. The child's own docs are still checked.
  - **Typecheck coverage** also counts the projects in a child's `typecheck:app`
    script (`tsc --noEmit -p tests/worker`), run by the new "Typecheck (app
    projects)" gate and by `pnpm typecheck`; groot defines none.
  - The sign-in rate-limit test creates a user first, so a child whose first
    sign-in creates the owner still sees 401s.

## 3.2.1

### Patch Changes

- [`7ca439d`](https://github.com/AshikNesin/groot/commit/7ca439d3a64c39d53315ac1ba00dea28fd78e54a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add a supply-chain policy guard (`pnpm check:pnpm-policy`) that fails the build when `pnpm-workspace.yaml` is weakened: `trustPolicy: no-downgrade` or the `minimumReleaseAge` gate changed or missing, or a `trustPolicyExclude` entry that is not an exact `name@version` pin (bare name, `@*`, or a range). Runs in CI next to the design-tokens check; the pure verdict is covered by `tests/server/checks/pnpm-policy.test.ts`.

## 3.2.0

### Minor Changes

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): upgrade dependencies to the versions tiny-agents runs
  
  Every dependency groot shares with tiny-agents now matches its version, so a
  sync no longer conflicts on version ranges.
  
  - **Majors.** Vite+ 1.4 with Vitest 5, Sentry 11 (`@sentry/node`,
    `@sentry/cloudflare` and the build plugins), SimpleWebAuthn 14,
    better-sqlite3 13, jsdom 30, `@testing-library/jest-dom` 7,
    `@hookform/resolvers` 6, `@types/node` 26, changesets 3 (with
    `@changesets/changelog-github` 1) and `openai` 7.
  - **Minors and patches.** React 19.3, radix-ui 1.8, lucide-react 1.61, zod 4.6,
    TanStack Query 5.104, the CodeMirror pins, pi-ai 1.4 and the rest.
  - **Call sites.** Sentry 11 dropped `sendDefaultPii`; its `dataCollection`
    defaults already attach user info, cookies and headers, so both entries just
    drop the option. SimpleWebAuthn 14 renamed `AuthenticatorTransportFuture` to
    `AuthenticatorTransport`.
  - **Changesets 3** skips private packages unless asked, so
    `.changeset/config.json` sets `privatePackages: { version: true, tag: false }`
    to keep versioning the private kit packages (tags still come from the
    release workflow).

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(kit): upstream the kit fixes and features made first in tiny-agents
  
  - **`@groot/ui`: Fluid motion in the primitives.** New `@groot/ui/motion`
    entry (`spring` tiers, `useModalPresence`, `FluidHighlight`). `Dialog` and
    `AlertDialog` spring in and stay mounted through their exit; `DialogContent`
    gains `size` (`sm` 400px default, `md`, `lg`, `xl`) and `position`
    (`center` / `top`). `TabsList` slides its selected pill (or `line`
    underline) and shows a hover pill; `Tooltip` is an inverted chip that springs
    in and fades out, with a 200ms provider delay; `Select`, `DropdownMenu` and
    `Command` share one gliding row highlight; `CommandDialog` opens top-anchored
    at `lg`, and `Command` gains a `CommandFooter` of keyboard hints. Existing
    props are unchanged. Client tests should set
    `MotionGlobalConfig.skipAnimations = true` (see `tests/client/setup.ts`).
  - **`@groot/ui`: `Breadcrumbs`.** `<Breadcrumbs page={job.name}><Link to="/jobs">Jobs</Link></Breadcrumbs>`
    places the list items and separators, so a separator can't land inside an
    item. Storage (`@groot/shell`) and JobDetail (`@groot/jobs`) use it.
  - **`@groot/shell`: login returns to the page that asked for it.**
    `ProtectedRoute` passes the location to `/login`, and a successful password
    or passkey sign-in goes back there (in-app paths only) instead of `/`.
  - **`@groot/shell`: Inter is no longer imported by `index.css`.** Tailwind
    inlined that `@import` before Vite saw it, so the font files were never
    emitted and production served `index.html` in their place. Import it from
    your client entry instead: `import "@fontsource-variable/inter";` before
    `import "@groot/shell/index.css";`.
  - **`@groot/shell`: fixes.** Auth pages use `min-h-dvh`; the dev demo
    credentials have a space after the label; the page scrollbar follows the
    theme; Storage's icon buttons have accessible names, its select column has a
    screen-reader header, folders show `-` for Modified instead of the epoch,
    folder names have readable contrast, and viewing a UTF-8 text file no longer
    shows mojibake. The row buttons' names include the file name, so an e2e
    locator like `getByRole("cell", { name })` needs `exact: true`. The passkey card title is a level-2 heading.
  - **`@groot/jobs`: accessible state filter.** The overflow state menu sits
    beside the tab list (a tablist may only hold tabs) and has a label.
  - **`@groot/core`: fixes.** Storage downloads of `text/*` with no charset are
    served as `charset=utf-8`. Login re-hashes a password stored with an older
    PBKDF2 iteration count (`needsRehash`).
  - **App: missing build files 404.** The Node SPA fallback answers a request for
    a missing asset (`/assets/*`, common static extensions) with a 404 instead of
    `index.html`, and the client reloads once when a lazy chunk fails to load
    after a deploy.

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(ci): one static gate list, boundary lint rules, doc and migration checks, a frozen test clock and dead-code checks
  
  - **One gate list.** `scripts/gates.mjs` holds every static check;
    `pnpm verify:static` runs it locally and the Tests workflow runs it in CI
    (`pnpm verify` adds the test suites). `pnpm check:coverage` fails a check
    that runs outside the list.
  - **Boundary lint rules R1–R9** (`scripts/lint/boundaries.ts`, run by
    `pnpm check`): packages never import `apps/`, core stays runtime-neutral, no
    raw `process.env`, `cn` from `@groot/ui/lib/utils`, breadcrumbs through
    `Breadcrumbs`, no transactions in packages, only `bootstrap()` sets `db` and
    no second database driver (the D1 entry is a driver home), and only the
    session guard throws `sessionInvalid()`. `no-unused-vars` is an error.
  - **AGENTS.md is a rule table** pairing each rule with its enforcer;
    `check-rule-table.ts` keeps it in step with the lint ids.
  - **New gates.** `pnpm check:doc-refs` (paths, links and scripts docs name
    exist), `pnpm check:migrations-immutable` (no edit to a migration on main;
    the generated `apps/web/drizzle/index.ts` is exempt), `pnpm check:dead`
    (knip), and the kit export guard now fails a removed named export unless
    `scripts/kit-export-removals.json` approves it.
  - **Changesets gate.** Only changesets and `.no-release/` reasons the branch
    adds count, a changeset naming a package outside the workspace fails, and
    the root package is read from `package.json`.
  - **Tests.** `pnpm typecheck` compiles every test (server, client and e2e,
    incrementally). Both setups freeze `Date` at `FIXED_NOW`
    (`tests/test-clock.ts`); wait with `until()` / `eventually()` from
    `tests/server/fixtures/until.ts`. Both files now sync to child projects, and
    `tests/server/checks` and `tests/server/scripts` sync with `scripts/**`.
  - **Hooks.** Pre-push runs `pnpm typecheck`; pre-commit skips gitleaks when it
    is not installed (CI scans every PR and push with a pinned gitleaks through
    `scripts/secret-scan.sh`). The hook stubs in `.vite-hooks/_` are tracked and
    `core.hooksPath` is relative, so every worktree runs its own hooks.
  - **Sync tooling.** Temporary clones use `mkdtemp`, so two in the same
    millisecond (or under the frozen clock) no longer share a directory.

- [#160](https://github.com/AshikNesin/groot/pull/160) [`9e61675`](https://github.com/AshikNesin/groot/commit/9e61675a794c2c4af0f86f4240822f0557e16c26) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): TypeScript 7, the native compiler
  
  `pnpm typecheck`, the pre-push hook and every typecheck gate now run `tsc` 7.
  TypeScript 7 ships no classic JS API, so the scripts that walk the AST
  (`scripts/check-kit-exports.ts`, `scripts/check-typecheck-coverage.ts`,
  `scripts/codemods/remove-dead-code.ts`) import it from
  `@typescript/typescript6`, Microsoft's side-by-side TS 6 package. A child
  project that adds its own AST script should do the same.

### Patch Changes

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): take the latest compatible releases
  
  Vite+ 1.5 with Vitest 5.1, hono 4.13, jose 6.2.15, motion 14.10, Tailwind
  4.3.5, wrangler 4.158 and jsdom 31. `@earendil-works/pi-ai` stays at 1.4.0:
  1.5.0 drops `Type`, `TSchema` and `Static` from its `compat` entry, which
  `@groot/ai` imports.

- [#159](https://github.com/AshikNesin/groot/pull/159) [`fd7c1e0`](https://github.com/AshikNesin/groot/commit/fd7c1e04a0c26d0e75b0bae31d08757bdfb8bacb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): `@hono/node-server` 2
  
  2.0 drops Node 18 (groot requires Node 24) and the Vercel adapter (unused);
  the API the Node entry uses (`serve`, `getRequestListener`, `serveStatic`) is
  unchanged. 2.1.x hardens `serveStatic`: it serves only GET and HEAD, and
  rejects paths that still hold `%` after decoding or contain a raw backslash.

- [#156](https://github.com/AshikNesin/groot/pull/156) [`6e83765`](https://github.com/AshikNesin/groot/commit/6e83765462d2d7cab627c572fc20092f073859ba) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): `@cloudflare/workers-types` 5
  
  The v5 typings declare R2's `list({ include })`, so the R2 adapter types its
  list options as `R2ListOptions` instead of relying on an untyped object.

## 3.1.0

### Minor Changes

- [`b5b1529`](https://github.com/AshikNesin/groot/commit/b5b1529bea1f45a0eeddcb3f71f59b32b96139e4) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(groot): drop the resolve-time package.json merge and migrate-layout

  `pnpm groot:resolve` no longer re-runs the deterministic `package.json` merge.
  Sync already applies it, and a `package.json` only reaches the conflict
  manifest when that merge cannot run (invalid JSON or a non-object managed
  section), so resolve now hands it to the pi agent like any other file, and the
  pi CLI is checked once up front. The merge itself moves to
  `.groot/lib/package-json-merge.ts`.

  `.groot/migrate-layout.ts` (the one-time pre-2.0 layout and Prisma migration)
  is removed. Projects still on the pre-2.0 layout can run it from the v2.4.1
  tag; see "Upgrading a pre-2.0 project" in `docs/guides/sync.md`.

- [`3078cde`](https://github.com/AshikNesin/groot/commit/3078cdee69f604c8ef37b2cc98d38dc23ac59c3b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(groot): run groot:upstream through the sync engine

  `pnpm groot:upstream` now three-way merges each locally changed synced file
  onto groot HEAD, with the last sync as the base (read from
  `refs/groot/baseline` like sync does, else groot at `last_sync.commit`),
  instead of copying the child's file over groot. Groot's changes since the
  child last synced are kept. Files where both sides changed the same lines are
  listed as conflicts and left out of the PR; run `pnpm groot:sync` first.
  Files groot has deleted since are listed and skipped, and `--all` takes every
  file that merges cleanly. Sync, resolve and upstream now share one merge-base
  lookup and conflict-manifest schema in `.groot/lib/sync-state.ts`.

### Patch Changes

- [`72d3bde`](https://github.com/AshikNesin/groot/commit/72d3bde964c3f407292720d2f1b7400fb4b1d738) Thanks [@AshikNesin](https://github.com/AshikNesin)! - ci: run the design-token check inside the test workflow

  `pnpm check:tokens` now runs as a step of `.github/workflows/test.yml`, and the
  separate `check-design-tokens.yml` workflow (whose path filters had to be
  policed by `pnpm check:coverage`) is gone. `check:coverage` now only guards the
  declared test ownership map. `uiSourceRoots()` leaves `.groot/lib/patterns.ts`;
  the token checker owns its UI roots (`packages/*/src`, `apps/*/src/client`).

- [`1f33ccc`](https://github.com/AshikNesin/groot/commit/1f33cccf00d1074e350194cdb03350fc4544b011) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Job housekeeping costs what it deletes, not what the tables hold.

  - **Once per interval across isolates:** the 10-minute housekeeping gate was an
    in-memory timestamp, so every fresh Workers isolate swept again, up to once
    per cron fire. The last run time now lives in the `jobs:housekeeping:lastRunAt`
    kv row, claimed with one compare-and-set upsert; the in-memory check stays as
    a fast path for the Node poller.
  - **No more orphan-log scan:** `housekeeping()`, `deleteJob()` and
    `purgeJobsByState()` delete the logs of the jobs they remove through the new
    `deleteJobLogs(ids)` (`@groot/jobs/server/logger`, chunked under D1's
    100-parameter limit) instead of `DELETE … WHERE job_id NOT IN (SELECT id FROM
jobs)`, which read every `job_logs` row. A job deleted while its handler runs
    has its late log rows removed when the tick finishes it.
  - **Indexes:** `kv_expires_at_idx` (`@groot/core`) and
    `jobs_state_completed_at_idx` (`@groot/jobs`), in migration
    `0001_housekeeping_indexes.sql`. The Worker applies it on its next first
    request; Node on boot.

  Logs orphaned before this release are no longer swept. To remove them once:
  `DELETE FROM job_logs WHERE job_id NOT IN (SELECT id FROM jobs);`

- [`1f59d1b`](https://github.com/AshikNesin/groot/commit/1f59d1b2190274f9a9cc362049e3ea4b29f26977) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Gitleaks' two generic rules now match quoted literal values only, so ordinary code (`password: z.string()`, `const token = makeToken()`) no longer blocks commits; the demo login's credentials carry an inline `gitleaks:allow`. Sync tooling: a malformed conflict manifest or `boilerplate-sync.json` is reported as such instead of being treated as "nothing pending" / "not found"; `package.json` without a sync baseline is merged instead of getting conflict markers. `groot:setup` rejects names that give no usable slug, renames the Worker whatever its current name, and no longer breaks on `|`, `&` or `\` in the app name.

- [`1a38cc2`](https://github.com/AshikNesin/groot/commit/1a38cc221122ba029a6820bcab9ea7f3ca9f402b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - sync: `scripts/seed.ts` is app-owned

  The seed imports the app's own schema (the template seeds todos), so a synced
  copy crashed `pnpm dev` and `db:seed` in any child without those tables. It is
  now a skip pattern: children keep and edit their own seed, `groot:sync` no
  longer overwrites it. Children that already listed it in
  `additional_exclusions` can drop that entry.

- [`84750cd`](https://github.com/AshikNesin/groot/commit/84750cd5a3b5f8b4553b09573b3e80ebed784ce7) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: staged secret scan, one Sentry release, `.env` in dev scripts

  - The pre-commit hook runs `gitleaks protect --staged`. Without `--staged`
    gitleaks read the working tree against the index, so already-staged content
    (what the commit contains) was never scanned.
  - `vite.config.ts` passes the computed release to `sentryVitePlugin`, so client
    and server source maps upload under the same release when `SENTRY_RELEASE` is
    unset.
  - `pnpm dev`, `pnpm db:seed` and `pnpm db:migrate` load `.env` before resolving
    `DATABASE_URL`; a `DATABASE_URL` in `.env` was ignored by the seed step and
    the dev server.
  - The client `QueryClient` no longer retries mutations, so a flaky network
    cannot submit a POST twice.
  - `pnpm groot:setup` treats portless as required (`pnpm dev` runs through it)
    and installs it by default.
  - `@groot/jobs`: a schedule without a timezone shows "Server time" on the
    dashboard instead of "UTC", and the docs comments say what croner does (the
    process time zone: UTC on Workers, `TZ` on Node). The no-handlers log no
    longer names the removed `registerJobHandlers()` export.

- [`1a38cc2`](https://github.com/AshikNesin/groot/commit/1a38cc221122ba029a6820bcab9ea7f3ca9f402b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - tooling: `pnpm check:tokens` ignores comment lines

  A comment explaining why a class is avoided (e.g. "replaces the kit's
  `transition-all`") no longer fails the design-token gate; only code is checked.

## 3.0.0

### Major Changes

- [#133](https://github.com/AshikNesin/groot/pull/133) [`c1fdac9`](https://github.com/AshikNesin/groot/commit/c1fdac9cc529d7292d9694b79b9b1fbc48df766a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Rebuild the server on Hono + Drizzle (SQLite only) so the same app runs on Node and on the Cloudflare Workers free plan.

  **Breaking changes**

  - **HTTP layer:** Express is gone. Routers are plain `new Hono<AppEnv>()`; handlers return `ok(c, data, status?)` / `noContent(c)` (`@groot/core/utils/api-response.utils`) and read input with `await parseBody(c, schema)`, `parseQuery(c, schema)`, `parseId(c.req.param("id"))`, `requireUser(c)`. `createRouter`, `handle`, `createServer`, `setupSpaFallback`, `setupErrorHandling`, `startServer` and the Express-typed middlewares no longer exist; use `createApp({ routes })` from `@groot/core/app` and the runtime entries `apps/web/src/server/entry.node.ts` / `entry.worker.ts`.
  - **Database:** Prisma and PostgreSQL support are removed. The schema is Drizzle TypeScript (`packages/core/src/database/schema.ts`, `packages/jobs/src/server/schema.ts`, `apps/web/src/server/db/schema.ts`), `db` comes from `@groot/core/database` and is set by `bootstrap()`, migrations are generated with `pnpm db:generate` into `apps/web/drizzle/` and applied on boot (Node) or with `pnpm db:migrate:worker` (D1). Table and column names changed (`users`, `passkeys`, `todos`, `kv`, `jobs`, `job_schedules`, `job_logs`, snake_case columns): existing databases need a fresh migration or a one-off data copy.
  - **Jobs:** pg-boss and honker are replaced by a table-backed queue. `JobQueueAdapter`, `initJobQueue`, `getJobQueue`, the adapter subpaths, `controller` and `error-handler` are removed. Jobs are `Job` rows with camelCase fields (`runAt`, `startedAt`, `completedAt`, `retryLimit`, `retryCount`, `retryDelay`, `output`, `error`, `singletonKey`) and five states (`created`, `active`, `completed`, `failed`, `cancelled`). Handlers receive `{ id, name, data, attempt, logger }` and may return an output value. Schedules are one per job name (no `key`). `runTick()` drives the queue: polled on Node (`startWorkers()`), cron trigger on Workers, and inline after `addJob()`.
  - **Config and env:** `config.yml`, the YAML loader and varlock are removed. Configuration is `defineConfig()` in `apps/web/src/server/config.ts` on top of `defaultConfig(env)` (`@groot/core/config`); environment variables are validated by the Zod schema in `@groot/core/env` and documented in `.env.example`. Development needs no `.env`; production requires `JWT_SECRET_KEY`, `ADMIN_AUTH_KEY`, `ORIGIN` and `RP_ID`.
  - **Auth:** passwords are hashed with PBKDF2-SHA256 (WebCrypto) instead of bcrypt, JWTs are issued with `jose`. Existing bcrypt hashes are not accepted; users must reset their passwords.
  - **KV:** Keyv is replaced by the `kv` table (`kv`, `createNamespaceKv`, `purgeExpiredKv` in `@groot/core/kv`) with a slightly different API (`list(prefix)`, `clear(prefix)`).
  - **Logger:** pino is replaced by a small structured logger with the same call shape (`logger.info(data, msg)`, `.child()`); `createRequestLogger` now takes a plain descriptor and request context lives in `@groot/core/context`.
  - **Storage:** the files-sdk adapter is injected through `bootstrap({ storage })`: `localStorage()` on Node, `r2Storage(env.STORAGE)` on Workers. `STORAGE_DRIVER` and the bundled S3 adapter are gone (pass `files-sdk/s3` yourself if you need it).
  - **Build output:** the client builds to `dist/client` and the Node bundle to `dist/server/bundle.js`; `pnpm start` migrates on boot (no `prestart`).

  **New**

  - Cloudflare Workers target: `wrangler.jsonc` (D1, R2, Static Assets, one cron trigger), `pnpm dev:worker`, `pnpm check:worker`, `pnpm deploy:worker`, `docs/guides/deploy-cloudflare.md`.
  - Zero-config local development (`pnpm dev` with no `.env`), `pnpm db:studio`, `pnpm db:seed`.

## 2.6.2

### Patch Changes

- [#123](https://github.com/AshikNesin/groot/pull/123) [`297f957`](https://github.com/AshikNesin/groot/commit/297f957bc0fcda60dcb63deb770bda7860e92b7e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Complete the typecheck graph: add a client typecheck script and CI step, and a coverage guard that fails when a source file belongs to no checked project. Repo-owned `.d.ts` files under the covered roots are typechecked in a dedicated skipLibCheck:false pass instead of counting toward coverage unchecked. The two live fixes touch kit source: the jobs client re-export path in `packages/jobs/src/client/types.ts`, the `cn` import in `packages/shell/src/components/PasskeyManager.tsx`, and the tooltip entry added to the `packages/ui/src/index.ts` barrel (tooltip.tsx existed since e997f40 but was never exported from the barrel before this PR), so the three kit packages carry the same patch as the root.

- [#122](https://github.com/AshikNesin/groot/pull/122) [`40de95e`](https://github.com/AshikNesin/groot/commit/40de95ede088848a6fd3e625cbc188e1dcf8e140) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - fix(sync): derive kit-test sync classification from a declared ownership map

  Sync classification used directory-name pattern lists that encoded an obsolete layout: `tests/server/core` and `shared` no longer exist, while the real suites (`tests/server/server`, `api`, `prisma`) fell through to drift, so a kit bug fix could sync without its regression test. Test paths now classify from a declared area→owned-source map (`TEST_AREA_OWNERSHIP` in `.groot/lib/patterns.ts`); the three recorded paths (worker, adapter-parity, schema-parity) classify as sync again, and child-owned `apps/web/src` stays out.

  The ownership classifier also changes what `check:tokens` scans: its UI source roots now derive from the same map as a `packages/*/src` glob, so **server-side package source (`packages/ai/src`, `packages/core/src`, `packages/jobs/src`) is now linted for raw palette classes and shared-primitive rules that previously applied only to client-side dirs**. This is deliberate — the explicit four-dir list let a brand-new `packages/charts/src` escape the check entirely — but it widens the blast radius: an unrelated server-side PR can now be blocked by a styling rule, and a raw palette color in a package the old list never scanned will fail `check:tokens` for the first time.

  A new `check:coverage` script (run on every PR in test.yml, because the token workflow is itself path-filtered and cannot guard its own filters) fails when: a workflow path filter references a directory or file that no longer exists; a UI or owned source root matches no directory on disk; or a declared ownership area is missing on disk or holds no test files. What it does not catch: a renamed test area is caught only through the ownership map (the guard pins the map to disk, it does not watch the workflow filters for test areas, which they never list), so moving a suite out of a declared area still needs the map edit the failure message names.

  `groot:sync` no longer resurrects a file a child deliberately deleted on the first sync after that path becomes kit-owned. The baseline ref is written from groot's tree with the current classifier, so a newly-owned path had no base entry and reconcile treated it as a new upstream file (auto-apply) even when the child's own history recorded a committed deletion. The first-adoption guard in the engine now consults the child's history (`wasEverTracked`) on that branch too, routing it to `keptLocalDeletions` — the same signal that already distinguished real deletions from phantoms. A committed deletion now wins on first adoption exactly as it does on every later sync.

- [#126](https://github.com/AshikNesin/groot/pull/126) [`09fea32`](https://github.com/AshikNesin/groot/commit/09fea322f9fa0c12397d8dccbc88638612dd99ca) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Make migration ownership checkable: add `pnpm check:schema` (SQLite honker diff and Postgres pg-boss containment), a boot-time provider assertion in `@groot/core` that fails fast when the generated Prisma client's engine contradicts `DATABASE_URL`, and remove the dead `DATABASE_ENGINE` selectors in favor of `DATABASE_URL` plus `pnpm prisma generate`.

- [#125](https://github.com/AshikNesin/groot/pull/125) [`975530b`](https://github.com/AshikNesin/groot/commit/975530b70a71aafc11ae786c3f8fcfc14a71d81c) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - fix(build): give the production artifact one dependency owner

  The emitted server bundle imported `@prisma/client` runtime subpaths while `@prisma/client` sat in devDependencies, so a production-pruned install had no owner for the code the bundle loads at boot. The client is now a root dependency, and a new `check:closure` script asserts every external bare import in the real build's esbuild metafile resolves to a root production dependency, a Node builtin, or a tested exemption (the dev-only vite-plus dynamic import). CI builds then boots a production-pruned copy of the artifact and requires the `/health` endpoint to answer.

## 2.6.1

### Patch Changes

- [`960a9c1`](https://github.com/AshikNesin/groot/commit/960a9c15e059e49b2edcfb837875c9efc399190d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add DLS composition components: DataField/DataFields, StatTile, listRowClass

  Ships the recurring higher-order patterns the DLS audit found hand-rolled across groot and the child projects (nesins-finance-api alone had 9 files of drifting dt/dd display fields; list-row hover treatments appeared in 86 child files).

  - `@groot/ui/display` (new): `DataField` (label/value pair, `dt`/`dd`, meta-label typography) + `DataFields` (responsive 2→4 col grid wrapper). The display counterpart to form-`Field` from `@groot/ui/form`.
  - `@groot/ui/stat-tile` (new): `StatTile` — meta label + optional icon + `statClass` value, with a clickable/active variant for filter-stats (JobsStats' pattern).
  - `@groot/ui/list-row` (new): `listRowClass` / `listRowGridClass` — the interactive list-row treatments as class constants (`tableColumnHeaderClass` precedent; rows stay semantic elements). Unblocks child projects against the new transition-colors gate rule on next sync.
  - Consumers reconciled: JobOverview (local `Field` deleted), JobDetail singleton section, JobsStats (inline tile → `StatTile`), JobsTable (both row variants), ScheduledJobsPanel, Todos, PasskeyManager.
  - Docs: `docs/features/dls.md` gains a composition-components section (with the pull-don't-push doctrine); `docs/features/client.md` rules table extended.

- [`e95a091`](https://github.com/AshikNesin/groot/commit/e95a09100a8459eab096df4d414ba081d8454112) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Introduce the DLS: a closed type scale, Kumo-adapted rules, and enforcement

  Establishes the repo's Design Language System as a written spec plus enforced rules — built on the existing stack (Tailwind v4 + Radix/shadcn + cva), with Cloudflare's Kumo as reference, not dependency.

  - `@groot/ui/typography` (new): `Text` component + exported classes — `titleClass`, `h1Class`, `statClass`, `displayClass`, `monoClass`, `metaLabelClass`. The type scale is now closed; pages never pick `text-*` sizes ad hoc. `tableColumnHeaderClass` now equals `metaLabelClass` (one definition of the meta-label idiom).
  - 4 new gate rules in `scripts/check-design-tokens.ts` (9 total): `tracking-modified` (no `tracking-*`, except `metaLabelClass`), `font-bold` (banned; `font-semibold` is max), `transition-colors-hover` (instant color hover in pages; primitives exempt as the motion layer), `inline-mono-full-step` (inline mono at `text-[0.9em]`). `allow` lists now support directory-prefix entries.
  - Drift reconciled: `tracking-tight` removed from 8 headings; local meta-label copies in jobs → `tableColumnHeaderClass`; inline `font-mono text-sm` → `text-[0.9em]`; `transition-colors/all` removed from 18 page/shell sites (primitives keep theirs). Login h1 uses `h1Class`; marketing h2 uses `displayClass`.
  - Docs: `docs/features/dls.md` (spec + rationale + rejected alternatives); rules table extended in `docs/features/client.md`; AGENTS.md index link.
  - Agent skill: `.agents/skills/groot-dls/SKILL.md` — the distilled non-negotiables for AI sessions.

- [`81cfc6d`](https://github.com/AshikNesin/groot/commit/81cfc6d9797f3d51d6b79555ac933d1eebacb83a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Upgrade Prisma ORM from 7.8.0 to 7.10.0 (prisma CLI, @prisma/client, @prisma/adapter-pg, @prisma/adapter-better-sqlite3)

  7.9/7.10 are fix-and-feature releases within the 7.x line — no code changes were required (schema, prisma.config.ts, driver-adapter wiring, and generated-client imports all unchanged). Notable fixes that land with the bump: unique-constraint violations from nested writes now report the right `modelName` (P2002) including `@@map`/`@@schema` models, batched `findUniqueOrThrow()` misses correctly reject with P2025, parameter-chunked statements execute atomically with rollback, `@prisma/adapter-better-sqlite3` maps the full `SQLITE_BUSY` family to typed errors, and `@prisma/adapter-pg` preserves constraint names in P2002 errors. Also relevant to this repo: the `prisma generate` opt-in agent-skills prompt is skipped in npm lifecycle scripts (this repo generates via `postinstall`), and the transitive `fast-uri` audit advisory is patched.

  `pnpm-workspace.yaml` adds a one-line `trustPolicyExclude` for `prisma@7.10.0`: that release was published without an npm provenance attestation after a broken publish-token incident on Prisma's side (see the `7.10.0-integration-fix-prisma-publish-token` dist-tag), which trips this repo's `trustPolicy: no-downgrade` guard. Verified benign — official `latest` tag, matching git tag and release notes, registry signatures intact — and scoped to that exact version so the exclusion dies with the next release.

- [`bb4e94d`](https://github.com/AshikNesin/groot/commit/bb4e94d544ce23d4e8fe35411ff2fcc72bec4c3c) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(settings): session-authorize app settings writes — the UI write path was dead code

  `PUT`/`DELETE /api/v1/settings/:key` required an `x-admin-auth-key` header that the browser client never sends, so every signed-in user clicking "Add Setting", "Save changes", or "Delete" received a 401 — and the axios 401 interceptor then cleared their session and bounced them to `/login`. Writes are now authorized by the session (the router already mounts behind `jwtAuthMiddleware`), matching the settings UI that has always shipped. The admin key remains reserved for machine endpoints (`POST`/`GET /auth/users`).

  Covered by an e2e round trip: create → edit description + JSON → save → full reload → persisted → delete via confirm dialog.

- [`9477a61`](https://github.com/AshikNesin/groot/commit/9477a61b24c2f2d722ceb476cba652c34af96acb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(storage): prune emptied directories after folder delete on the local driver

  `deleteFolder` removed every object under the prefix, but the fs adapter leaves the now-empty directories on disk — `local/uploads` accumulated empty husks forever. Invisible in the UI (listings are file-driven) but a real disk leak; S3 has no on-disk directories so it was unaffected. The service now walks the deleted prefix bottom-up after the batch delete and `rmdir`s emptied directories, with a containment guard so a crafted folder path can never escape the uploads root.

  The uploads root moved to a shared `LOCAL_UPLOADS_ROOT` constant (`storage/files.ts`) so the adapter config and the prune can't drift apart. Regression-locked by unit tests (nested folder prune, trailing-slash validation) and an on-disk assertion in the storage e2e folder-lifecycle test.

## 2.6.0

### Minor Changes

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Switch the default deploy pipeline from nixpacks to railpack (Railway config-as-code) and make AWS\_\* env vars conditional

  The repo now deploys through railpack (`railpack.json`, `railway.json`) instead of nixpacks (`nixpacks.toml` removed), with `docs/guides/deploy.md` documenting the Railway flow. `AWS_*` vars in `.env.schema` are now `@required=eq($STORAGE_DRIVER, s3)` — they apply only when the S3 driver is selected, so local-driver setups no longer fail env validation for missing S3 credentials. The railpack runtime image also installs `libsqlite3-0` so the SQLite build boots on Railway.

### Patch Changes

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Declare RP_NAME/RP_ID/ORIGIN in .env.schema and mark them @public — unblock passkey responses

  config.yml resolves the WebAuthn relying party from `{{ env.RP_NAME }}` / `{{ env.RP_ID }}` / `{{ env.ORIGIN }}`, so these vars must be declared (with dev defaults; required in production). They are also marked `@public`: varlock treats every schema item as sensitive by default and patches `ServerResponse.end` to scan for leaked values — but the passkey endpoints intentionally return rpId/rp.name in WebAuthn options (the protocol requires it), so every `/passkey/*/options` response was killed with "DETECTED LEAKED SENSITIVE CONFIG - RP_NAME" once the app ran with the vars set.

## 2.5.1

### Patch Changes

- [`ad66460`](https://github.com/AshikNesin/groot/commit/ad66460a87a47ce11509455480e521c90f2f014d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(build): make Sentry naming configurable and harden the prod bundle externals

  - Sentry release tags now derive from `package.json` `name` instead of a hardcoded `groot` prefix (both `scripts/build.mjs` and `vite.config.ts`), and the upload project is `SENTRY_PROJECT` (falling back to the package name). Child repos no longer need to fork these files just to rebrand Sentry.
  - Externalize `vite-plus` and `@vitejs/plugin-react` in the server bundle. `packages/core/src/server.ts` dynamically imports `vite-plus` in dev; bundling it left stray `import("vite")` calls in `dist/bundle.js`, and both packages are devDependencies that don't exist in production — boot fails with `ERR_MODULE_NOT_FOUND` / `Cannot find package vite`.
  - `copyPublicAssets` now copies from `apps/web/public` (Vite's `publicDir`) instead of the non-existent `apps/web/src/server/public`.
  - `.gitignore`: also ignore `packages/core/generated` (the current location of the generated Prisma client; the old `packages/database/generated/prisma` entry predates the v2 layout).
  - `.env.schema`: new `SENTRY_PROJECT` build-time variable.

## 2.5.0

### Minor Changes

- [`d358162`](https://github.com/AshikNesin/groot/commit/d358162c46fa9fe0b0ebc26dbaa148dbb0d95548) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(ai): introduce the `@groot/ai` package

  - The AI adapter moves from `@groot/core/ai` to a dedicated `packages/ai` (`@groot/ai`). **Breaking:** update imports from `@groot/core/ai` to `@groot/ai`.
  - Adds custom OpenAI-compatible endpoint support (`baseUrl` + `headers`), so gateways like Cloudflare AI Gateway work through pi-ai instead of a hand-rolled client.
  - Adds `definePrompt()` + `ai.execute()` for typed prompt tasks with Zod-validated input and output, and per-call model overrides via `ai.withModel()`.
  - Adds `getModelCapabilities()` for native image/document support detection.
  - Fixes `generateObject()`'s object check under Zod 4, surfaces provider errors via `stopReason`, and adds an `embeddingModel` config (embeddings no longer reuse the chat model id).

## 2.4.1

### Patch Changes

- [#100](https://github.com/AshikNesin/groot/pull/100) [`2615915`](https://github.com/AshikNesin/groot/commit/261591505814484e5e90f219e8e48c22a787b1c4) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(build): assert bundled Prisma provider matches DATABASE_ENGINE

  The generated Prisma client is bundled into dist/bundle.js, so the database
  engine is baked in at build time. If the build environment resolves a different
  DATABASE_ENGINE than the runtime one, the driver adapter and the bundled client
  disagree and the server crashes on boot ("The Driver Adapter `@prisma/adapter-pg`
  ... is not compatible with the provider `sqlite`").

  The build now asserts the bundled `activeProvider` matches `DATABASE_ENGINE`
  after esbuild runs, turning this class of mismatch into a build failure instead
  of a boot crash. The check is engine-agnostic and works for both sqlite and
  postgres builds.

- [#102](https://github.com/AshikNesin/groot/pull/102) [`011c6d5`](https://github.com/AshikNesin/groot/commit/011c6d5595ea9e4fff8911f56e497e497aecb380) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fix pg-boss jobs list showing blank metadata; replace native confirm with a styled dialog

  The jobs dashboard table was missing data for pg-boss (Postgres) jobs: the
  "Started" column showed "—", "Created" showed "N/A", retry counts read 0, and
  expire/keep-until/dead-letter were empty — for _every_ job in the list (active
  jobs most visibly, since they always have a `started_on`). The stats counts at
  the top of the page were correct; only the per-row metadata was broken.

  Root cause: the raw-SQL dashboard queries (`getJobs`/`getJobsByState`/
  `getFailedJobs`) aliased columns to lower-case keys (`startedon`), but the
  shared `normalizeBossJob` reads pg-boss's camelCase shape (`startedOn`), so
  every camelCase field resolved to `undefined` → null/empty/0. Only
  `getJobById` (pg-boss's own accessor) was correct, which is why the detail
  page showed the right values. Fixed by aliasing the raw-SQL projection to
  camelCase (double-quoted so Postgres preserves case), matching the shape
  `normalizeBossJob` reads, so both paths agree.

  Also replaces every native `window.confirm()` — jobs page (bulk re-run,
  purge-by-state, delete job, cancel scheduled job) and storage page (delete
  files, delete folder) — with a new shared `ConfirmProvider`/`useConfirm`, a
  thin imperative convenience layer over a Radix `AlertDialog` primitive (a port
  of shadcn's `alert-dialog`). Both live under `@groot/ui/primitives` so callers
  know they are composed/Radix-backed, not direct shadcn re-exports. Using
  AlertDialog gives correct confirm semantics: the dialog can ONLY be closed by
  the action/cancel buttons or Escape (not by clicking the overlay), so a
  confirmation can never be dismissed accidentally. `Button` now exports a named
  `ButtonProps` so the alert-dialog action/cancel slots compose with the shared
  button variants (destructive, outline).

## 2.4.0

### Minor Changes

- [`12728ef`](https://github.com/AshikNesin/groot/commit/12728ef7be3a58c585c0b80b5c6d05f8ffc9742c) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Remove local Docker PostgreSQL container management

  The repo now defaults to SQLite (zero-infra local dev). The Docker-based
  Postgres container automation (`scripts/lib/docker-db.ts`, the `docker:db`
  CLI, the `LOCAL_DB_DOCKER_PORT` env var, and the connection-string helper
  scripts) was rarely used and added maintenance surface, so it's been removed.

  Postgres engine support is unchanged: `DATABASE_ENGINE=postgres` still works
  locally and in CI — you now just bring your own Postgres and set `DATABASE_URL`
  explicitly. `scripts/dev.ts` and `scripts/ensure-test-db.ts` no longer manage
  a container; they migrate, seed, and start against whatever `DATABASE_URL` you
  provide. The CI postgres matrix leg is unaffected (it already used a service
  container).

  **Migration:** if you relied on `pnpm docker:db` or the auto-started Docker
  container for local Postgres dev, run your own Postgres and set `DATABASE_URL`
  (and `DATABASE_ENGINE=postgres`) directly. SQLite users need do nothing.

## 2.3.0

### Minor Changes

- [#77](https://github.com/AshikNesin/groot/pull/77) [`e0d78f5`](https://github.com/AshikNesin/groot/commit/e0d78f5d17c27df512cd53ec20277ffdc9cf19bb) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - feat: dual database engines (SQLite default, PostgreSQL opt-in) + job-queue adapter

  The boilerplate now runs on **SQLite by default** and **PostgreSQL as an opt-in**
  via `DATABASE_ENGINE`, with the background job queue running on a matching
  engine-specific adapter. Application code is engine-agnostic.

  ## @groot/core

  - **Engine selection.** `DATABASE_ENGINE=sqlite` (default) uses
    [better-sqlite3](https://github.com/WiseLibs/better-sqlite3);
    `DATABASE_ENGINE=postgres` uses PostgreSQL via `@prisma/adapter-pg`. The
    driver adapter, the KV backend, and the job queue are all selected by this
    single switch.
  - **Two Prisma schemas kept in parity.** `apps/web/prisma/schema.sqlite.prisma`
    and `apps/web/prisma/schema.postgres.prisma` (Prisma requires a literal
    `provider`). A unit test (`tests/server/prisma/schema-parity.test.ts`)
    guards that the two stay in sync.
  - **`Json` columns on both engines.** Array/JSON fields use Prisma's `Json`
    type — native `JSONB` on Postgres, `TEXT` on SQLite — so the generated client
    types are identical (`runtime.JsonValue`) and there is zero app-code
    branching.
  - **KV backend follows the engine.** Keyv now uses `@keyv/sqlite` on SQLite
    and `@keyv/postgres` on Postgres (was Postgres-only).
  - **Generated client is engine-specific.** The generated Prisma client embeds
    the datasource provider, so switching engines requires regenerating it.
    `pnpm dev` / `pnpm test` (via the `pretest` hook) now regenerate for the
    active engine.

  ## @groot/jobs

  - **Job-queue adapter pattern.** A new `JobQueueAdapter` interface
    (`packages/jobs/src/server/adapter.ts`) captures the operations the rest of
    `@groot/jobs` needs. `client.ts` picks the implementation by engine:
    - **Postgres** → `PgBossAdapter` wraps [pg-boss](https://github.com/timgit/pg-boss).
    - **SQLite** → `HonkerAdapter` wraps
      [`@russellthehippo/honker-node`](https://github.com/russellromney/honker), a
      durable SQLite-backed queue with retries, visibility timeouts, dead-letter
      rows, and cron scheduling.
  - **Normalized job shape.** Both adapters return jobs in a shared `QueueJob`
    shape; feature handlers take a `JobContext<T>`. No `pg-boss` import remains in
    app code, and the dashboard is engine-agnostic.
  - New dependency: `@russellthehippo/honker-node` (SQLite engine only).

  ## groot (app)

  - **SQLite is the default engine.** `DATABASE_ENGINE` defaults to `sqlite`;
    set `DATABASE_ENGINE=postgres` to opt into PostgreSQL.
  - **Dual-engine CI.** `.github/workflows/test.yml` runs the full suite
    (typecheck, lint, test, build) on both engines via a matrix — Postgres leg
    uses a `pgvector/pgvector:pg18` service container. Convenience scripts:
    `pnpm test:sqlite`, `pnpm test:postgres`, `pnpm test:all`.
  - **Build.** Native modules (`better-sqlite3`, `sqlite3`, `pg`,
    `@russellthehippo/honker-node` + platform packages) are externalized in
    `scripts/build.mjs`.
  - **Docs.** New `docs/database-engines.md`; setup, quick-start, architecture,
    jobs, KV, testing, and migration guides updated for both engines.

  See `docs/database-engines.md` for the full engine matrix, the `Json` parity
  strategy, honker specifics, and migration/build gotchas.

## 2.2.2

### Patch Changes

- [`8959929`](https://github.com/AshikNesin/groot/commit/895992937c8ad5ccc519f0b33462f5447df18584) Thanks [@AshikNesin](https://github.com/AshikNesin)! - pin `pg` to a single workspace version so `@prisma/adapter-pg`'s `instanceof pg.Pool` check is robust

  `@prisma/adapter-pg` declares `pg` as a regular (non-peer) dependency, so pnpm
  is free to resolve a different `pg` instance for the adapter than the one
  `@groot/core` builds pools with. `PrismaPg`'s constructor recognises a passed-in
  pool via `pool instanceof pg.Pool` using its **own** `pg`. When the pool is built
  from core's different `pg` copy, the check returns false, the entire `Pool`
  object is misread as a `pg.PoolConfig`, its `connectionString` resolves to
  `undefined`, and every query connects to `pg`'s default endpoint (socket / :5432)
  instead of `DATABASE_URL` — surfacing as `ECONNREFUSED` while a raw `pg.Pool` to
  the same URL succeeds.

  This works today only by luck of lockfile deduplication; it regressed in a
  downstream repo once its lockfile drifted and re-split `pg`. Adding `pg` to
  `overrides` forces one version — and therefore one instance — across the whole
  workspace, so the `instanceof` check always holds regardless of lockfile state.
  Bump the override in lock-step with `@groot/core`'s declared `pg` range.

## 2.2.1

### Patch Changes

- [`389527c`](https://github.com/AshikNesin/groot/commit/389527c08e7cd33cd52ca1efe5a044c2e753fa07) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(e2e): fix e2e test runner — dev server startup, Prisma v7 import, and login selectors

  Three issues were preventing `pnpm run test:e2e` from passing:

  1. **Dev server failed to start** (`Cannot find module 'watch'`): the memory
     optimization PR inserted `--max-old-space-size=512` _before_ the `watch`
     subcommand in the tsx spawn args. `watch` is a tsx subcommand that must be
     the first argument; when a node flag precedes it, tsx enters "flags + script"
     mode and treats `watch` as a file path. Reordered so `watch` comes first.

  2. **Prisma v7 import broken** (`Named export 'PrismaClient' not found`):
     `tests/e2e/global-setup.ts` imported `PrismaClient` from `@prisma/client`,
     but Prisma v7 with a custom generator output path no longer re-exports
     `PrismaClient` from that package. Switched to importing the generated
     client directly (matching `packages/core/src/database/client.ts`).

  3. **Login form selector mismatch**: e2e tests targeted `getByLabel(/username/i)`
     but the login form's field label is "Email". Updated selectors to
     `getByLabel(/email/i)`.

## 2.2.0

### Minor Changes

- [`83b3a6f`](https://github.com/AshikNesin/groot/commit/83b3a6f1ce34a28299b00f18645faabf3e9569a8) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: unify API client, form handling, and server response flow

  A cross-cutting refactor of how the frontend talks to the API and how
  controllers shape responses, plus a shared Form primitive.

  ## @groot/core

  - Removed the `*System` namespace barrels (`AISystem`, `AuthSystem`,
    `ErrorSystem`, `KVSystem`, plus the passkey/settings/storage equivalents).
    Callers now use direct named imports instead of convenience namespaces.
  - Added `utils/controller.utils.ts` with `requireUser(req)` and
    `validatedBody<T>(req)` helpers, replacing repeated inline `req.user` /
    `req.body as` boilerplate across controllers.
  - Added `utils/api-response.utils.ts` to standardize controller response
    shapes.
  - Extracted shared Zod field shapes (`emailField`, `passwordField`) in
    `auth.validation.ts` so the client can reuse them for form validation
    (single source of truth).
  - Streamlined `error-handler`, `error-response`, `route-handler`, and
    `validation` middlewares.

  ## @groot/ui

  - Added a `Form` component (`form.tsx`) with `react-hook-form` integration and
    field helpers.

  ## @groot/shell

  - Reworked `lib/api.ts` (the `apiClient`) for simpler, more consistent request
    handling.
  - Added `useToastMutation` hook to standardize mutation + toast feedback.
  - Refactored `Login`, storage dialogs (`CreateFolderDialog`, `RenameDialog`),
    `PasskeyManager`, `AppSettings`, and the `useStorage` / `useAppSettings`
    hooks to build on the new Form component and apiClient.

  ## @groot/jobs

  - Refactored the client API layer (`api.ts`), `useJobs`, `useJobDetail`, and
    `JobsTable` to align with the new apiClient patterns.

## 2.1.0

### Minor Changes

- [#64](https://github.com/AshikNesin/groot/pull/64) [`ae54b49`](https://github.com/AshikNesin/groot/commit/ae54b4920f39b2dbd9432298855210cb4752cd57) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: reorganize codebase architecture

  - Flattened the `packages/` directory, merging `server`, `logger`, and `database` into `core`.
  - Renamed `client` to `shell`.
  - Moved boilerplate `auth`, `settings`, and `storage` modules out of `apps/web/src/client/pages` and into `@groot/shell`.
  - Replaced all legacy paths with their new equivalents in all codebase documentation, tests, and comments.

## 2.0.0

### Major Changes

- [`b9c4357`](https://github.com/AshikNesin/groot/commit/b9c435764904eb6094cff727bfbef2586217e5d2) Thanks [@AshikNesin](https://github.com/AshikNesin)! - # Breaking: pnpm workspace restructure

  The repository is now a pnpm workspace with `packages/` (boilerplate, synced)
  and `apps/web/` (app-owned, not synced).

  ## What changed

  - `client/src/ui` → `packages/ui` (`@groot/ui`)
  - `client/src/core` → `packages/shell` (`@groot/shell`)
  - `server/src/core` + `server/src/shared` → `packages/core` (`@groot/core`)
  - New `packages/core` (`@groot/core/database`) wraps the Prisma client
  - `server/src/app`, `server/src/index.ts`, `server/src/routes.ts` → `apps/web/src/server/`
  - `client/src/app`, `client/src/App.tsx`, `client/src/main.tsx` → `apps/web/src/client/`
  - `prisma/schema.prisma` generator output → `packages/core/generated/prisma`

  ## Migration for downstream repos

  Run the layout migration script:

  ```bash
  pnpm groot:sync              # get the new packages/ layout + migrate-layout.ts
  pnpm tsx .groot/migrate-layout.ts  # move files, update schema path
  pnpm install
  pnpm prisma generate
  pnpm groot:sync              # get updated import paths
  ```

  ## Why

  This restructure provides clear physical separation between boilerplate and
  app code. `packages/**` is always synced, `apps/**` is never synced. The sync
  pattern rules collapse to these two simple rules.

## 1.13.1

### Patch Changes

- [`f23a88b`](https://github.com/AshikNesin/groot/commit/f23a88b3a2fbfa19e1a949948c6f1af71684f876) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(sync): stop silently dropping synced files that were never committed

  The sync engine's `kept-local-deletion` bucket treated any file present in the
  baseline but missing from the working tree as an intentional local deletion.
  But the baseline is built from groot's tree, not the child repo's own history —
  so a file a prior sync wrote into the working tree but the child never
  committed (then swept, e.g. by `git clean -fd`) was indistinguishable from a
  deliberate `git rm`. The result: core synced files (stores, components, shared
  modules, skills, test mirrors) silently vanished from every future sync, only
  surfacing as a build break or as dozens of "Kept Local Deletions" the user has
  no memory of creating.

  The engine now consults the child repo's own history when classifying a
  missing-locally file: if the path was ever tracked on `HEAD` it's a real
  deletion (honored); if it was never committed it's a phantom and is restored
  from upstream on the next sync. The check is history-based (`git log -- <path>`)
  rather than a `cat-file -e HEAD:path` tree check, so committed `git rm`s are
  still respected — only never-tracked files are restored. Self-healing: one
  extra sync repopulates every lost file.

## 1.13.0

### Minor Changes

- [#55](https://github.com/AshikNesin/groot/pull/55) [`a468278`](https://github.com/AshikNesin/groot/commit/a46827823febc38373f20735af8c16b61902bb2f) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Performance, architecture, and accessibility pass driven by `react-doctor`. No
  breaking API changes.

  #### Performance

  - Parallelize independent awaits in the boilerplate sync engine
    (`.groot/lib/engine.ts`) — reconcile + apply phases now fan out per file.
  - Code-split CodeMirror behind `React.lazy` so it lands in its own chunk
    instead of the main bundle.
  - Fan out pg-boss per-queue setup and break the job index↔worker cycle.
  - Single-pass job filters and keyboard-toggle selection.

  #### Architecture

  - Split the four largest pages into focused components + custom hooks:
    `Jobs` (1433 → 132), `Storage` (629 → 171), `JobDetail` (474 → 128),
    `AppSettings` (339 → 206). Each sub-300 lines now.
  - Fix two `react-hooks/exhaustive-deps` findings with correct `useCallback`
    deps (no suppression comments).
  - Hoist pure helpers to module scope; adopt Zod 4 top-level format factories;
    make WebAuthn RP constants module-private.

  #### Fixes

  - Accessibility: breadcrumb current-page item now uses `aria-current="page"`
    instead of an incorrect `role="link"`; keyboard parity for input-group.
  - Remove derived-state syncing effects in favor of derived values.
  - Drop unused UI variant exports (`buttonVariants`, `badgeVariants`,
    `tabsListVariants`, `SkeletonVariants`) and the unused `TodoModel` class
    export.

  #### Tooling

  - Add `react-doctor` CI workflow, triage skill, and `doctor` script.
  - Drop redundant `@radix-ui/react-*` packages (covered by the `radix-ui`
    meta-package) and unused `p-limit`.
  - Delete the server bundle sourcemap after build; harden release install and
    add pnpm supply-chain gating.

## 1.12.0

### Minor Changes

- [`24d4895`](https://github.com/AshikNesin/groot/commit/24d4895e8564f2a7bf38ccf10ba27b8feca283b6) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Bump required Node engine to `24.x` and fix flaky Todos e2e selector.

  - **engines.node**: `>=22` → `24.x` (more restrictive; drop Node 22/23 support)
  - **e2e**: `Todos` page test now matches the page `<h1>` (`level: 1`) instead of any heading containing "todo", which was matching todo card titles (`<h3>`)
  - **.gitignore**: ignore local `.claude/settings.local.json`

## 1.11.0

### Minor Changes

- [#51](https://github.com/AshikNesin/groot/pull/51) [`feba7dc`](https://github.com/AshikNesin/groot/commit/feba7dc13d0a075b31ae60e958d7bc09d67d5715) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Port pending boilerplate improvements from downstream consumers:

  - **Auto-provisioned test database.** `pnpm test` now provisions an isolated
    `${dbName}_test` database in the same Docker container as dev, applies
    migrations, and runs the suite against it (dev DB untouched). New
    `TEST_DATABASE_URL` (test-env only), `scripts/ensure-test-db.ts`,
    `scripts/get-test-db-connection-string.cjs`, `ensureTestDatabase()`, a
    `pretest` hook, and `test:db:start` / `test:db:reset` scripts. `test` now
    runs with `NODE_ENV=test` so varlock's `forEnv(test)` resolution activates.
  - **Host-based test-DB safety guard.** `tests/server/_db-guard.ts`
    (`assertTestDatabase`) refuses to run unless the URL host is local AND the
    db name ends in `_test`, and hard-refuses known-prod hosts — so a
    misconfigured `TEST_DATABASE_URL` can never open a connection to a non-test
    database. Removed the orphaned duplicate `server/src/test/setup.ts`.
  - **`dev.ts` auto-reset of stale `db push`-managed dev DB.** Detects a
    database with tables but no `_prisma_migrations` table and resets it before
    `migrate deploy`, fixing the P3005 failure on the `db push` → `migrate`
    transition.
  - **`loadConfig()` accepts an optional schema parameter** so consumers can
    declare app-specific config sections without forking the synced schema.
  - **`core/lib/api.ts` no longer rejects falsy response payloads** (`0`,
    `false`, `""`, `null`) — uses an `undefined` check instead of falsy.
  - **`check-design-tokens.ts` bans `neutral`/`stone`** and uses an exact-path
    allowlist for the token layer.

## 1.10.0

### Minor Changes

- [#49](https://github.com/AshikNesin/groot/pull/49) [`dcddda6`](https://github.com/AshikNesin/groot/commit/dcddda6c012e0200160520002b9176617fe774bd) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): update all packages to latest; migrate Vite+ 0.2, Tailwind v4, TypeScript 6

  Updates 50+ dependencies to their latest versions and migrates the toolchain to
  Vite+ 0.2, Tailwind CSS v4, and TypeScript 6. Deprecated packages are replaced
  and latent lint warnings cleaned up.

  ### Toolchain migrations

  - **Vite+ 0.1 → 0.2** via `vp migrate`. The catalog now pins real `vitest@4.1.9`
    — the `@voidzero-dev/vite-plus-test` wrapper is removed in 0.2.x, which fixes
    `vp test`: it previously could not resolve the `vitest` bin through the stale
    `vitest → @voidzero-dev/vite-plus-test` catalog alias (the wrapper ships
    `dist/cli.js` but no `bin` field).
  - **Tailwind CSS v3 → v4.** PostCSS now uses `@tailwindcss/postcss`, and the CSS
    entry uses `@import "tailwindcss"` + `@config`, preserving the existing
    shadcn/HSL design-token theme and the `tailwindcss-animate` plugin.
  - **TypeScript 5.9 → 6.** Removed the deprecated `baseUrl` (made `paths`
    relative) to satisfy the TS6 deprecation.
  - **Vite 8.** `server.hmr.*` → `server.ws.*` for the HMR websocket config.

  ### Breaking dependency changes

  - `@mariozechner/pi-ai` → `@earendil-works/pi-ai@0.80` (the `@mariozechner`
    package is deprecated). Imports use the `/compat` shim, which preserves the
    existing `stream`/`complete`/`getModel` API surface.
  - `bcryptjs` 2 → 3, which ships its own types, so `@types/bcryptjs` is removed.
  - Other majors: `express-rate-limit` 7 → 8, `files-sdk` 1 → 2, `js-yaml` 4 → 5
    (fixed the named-export import in `config.loader`), `prisma` 7.8,
    `pg-boss` 12.25, `lucide-react` 0.x → 1.x, `react`/`react-dom` 19.2,
    `@sentry/node` 10.63, `@tanstack/react-query` 5.101, and more.

  ### Code cleanup

  - Resolved 13 pre-existing oxlint `no-unused-vars` warnings: removed unused
    imports, an unused controller parameter, and switched to an optional catch
    binding.
  - Fixed a `ThinkingLevel` local-use bug in the AI module's type re-exports.

  ### Validation

  - `pnpm build` ✓, `pnpm test` (140/140) ✓, `pnpm lint` (0 warnings) ✓.

## 1.9.0

### Minor Changes

- [`2c894e6`](https://github.com/AshikNesin/groot/commit/2c894e6c7eaa8da61bafa6327540a0144c22be8e) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(groot): v5 snapshot reconciliation + pi CLI resolve

  Rewrites the boilerplate sync engine from commit-diff detection to full-tree
  snapshot reconciliation, and replaces the in-process `@cline/sdk` agent with
  the pi coding agent CLI for conflict resolution.

  ### Sync engine (v5 snapshot reconciliation)

  - **Git-tracked baseline.** A parentless snapshot commit of every synced file
    at the last-sync state is stored as `refs/groot/baseline`. The baseline is
    rebuilt from the boilerplate checkout when missing or stale, making sync
    self-healing — no more "Invalid commit SHA" errors from shallow clones or
    rebased upstream history.
  - **Full-tree reconciliation.** Every synced file is classified across three
    trees (ours / base / theirs) in a single pass via a pure decision table
    (`.groot/lib/reconcile.ts`), replacing the old per-commit diff walk.
  - **Safe deletion sync.** Files removed upstream are deleted locally only when
    unmodified since the last sync; locally-modified deletions are flagged for
    review instead of silently dropped.
  - **Clean-tree precondition + crash-safe apply.** Sync refuses to overwrite
    files with uncommitted git changes unless `--force` is passed. The baseline
    ref and `boilerplate-sync.json` are advanced last, so a crash mid-apply never
    loses state or marks conflicts as resolved.
  - **Shared modules.** Sync logic extracted into `.groot/lib/` (patterns,
    config, git, acquire, baseline, reconcile, changelog, engine) to prevent
    drift between `sync.ts`, `resolve.ts`, and `upstream.ts`.

  ### Resolve (pi CLI)

  - **Replaces `@cline/sdk`.** Conflict resolution now shells out to the
    [pi](https://pi.dev) coding agent CLI (`pi -p`) in a locked-down single-shot
    mode: no session, no tools, no extensions, no skills, no prompt templates,
    no context files.
  - **Validated output.** The model's response is checked (non-empty, no conflict
    markers) before anything is written to disk. On failure it retries once with
    feedback, so a malformed response never reaches the working tree.
  - **Prerequisite change.** Install pi globally
    (`npm install -g --ignore-scripts @earendil-works/pi-coding-agent`) and
    authenticate with any pi-supported provider key (e.g. `ZAI_API_KEY`) or
    `pi` + `/login`. `@cline/sdk` is no longer a dependency.

  ### Tests

  - 22 unit tests for the reconciliation decision table
    (`tests/server/groot/reconcile.test.ts`).
  - 7 integration tests with fixture git repos covering check mode, apply +
    deletion sync, 3-way merge conflicts, `--skip-conflicts`, `--force`
    precondition, modified-file-deleted-upstream, and baseline self-healing
    (`tests/server/groot/sync-engine.test.ts`).

## 1.8.1

### Patch Changes

- `b7aa065` fix(groot): suppress package.json sync markers for non-managed keys

## 1.8.0

### Minor Changes

- [`e07a425`](https://github.com/AshikNesin/groot/commit/e07a4252f6a4ce0bf9c224b3e63c08e10b019298) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(groot): resolve conflicts with the Cline SDK + GLM Coding Plan

  `pnpm groot:resolve` no longer shells out to the global `pi` CLI
  (`@earendil-works/pi-coding-agent`). It now runs the [Cline SDK](https://docs.cline.bot/sdk)
  in-process — pinned as a `devDependency` (`@cline/sdk`) — on the
  [GLM Coding Plan](https://docs.z.ai/devpack/tool/cline) over Z.AI's
  OpenAI-compatible endpoint.

  Why: downstream repos no longer need to `npm install -g` a separate binary and
  authenticate it; `pnpm install` alone provides everything, version-pinned.

  Migration for `groot:resolve` users:

  - Set your Z.AI (GLM) API key: `export ZAI_API_KEY=...` (documented in
    `.env.schema`). The old `pi` global install + `/login` is no longer used.
  - The `--thinking` flag is removed (no GLM equivalent); `--model` is kept and
    defaults to `glm-5.2`. Override the provider entirely with
    `GROOT_RESOLVE_PROVIDER` / `GROOT_RESOLVE_BASE_URL` / `GROOT_RESOLVE_MODEL`.
  - Resolution is now more robust: the agent writes each resolved file through a
    controlled `write_resolved_file` tool that refuses to leave conflict markers
    behind. The deterministic `package.json` merge and the rest of the sync flow
    are unchanged.

  Requires Node 22+ (the Cline SDK floor); `engines.node` is now declared
  explicitly.

## 1.7.0

### Minor Changes

- [`8346573`](https://github.com/AshikNesin/groot/commit/83465738c05d3a541a72e51edc65d1764b41df18) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: update stale boilerplate setup script + add `pnpm groot:setup`

  The setup script had accumulated significant drift from the actual project
  convention. Rewritten to match the current codebase:

  - **Secrets**: Infisical references → Doppler (the project uses
    `@plugin(@varlock/doppler-plugin)` in `.env.schema`).
  - **Git hooks**: Python `pre-commit` tool → Vite+ hooks via `pnpm prepare`
    (`vp config` sets up `.vite-hooks/` with lint-staged + gitleaks).
  - **App name**: `RP_NAME` in `.env.schema` (gone) → `config.yml` where
    `app.name` and `passkey.rpName` actually live. Also updates the
    `@initDoppler(project=...)` reference in `.env.schema`.
  - **Removed dead seds**: logger service name and Sentry release are now
    derived dynamically from `config.app.name`, not hardcoded. `sentry.config.js`
    doesn't exist. `DATABASE_URL` is auto-derived from `package.json` name.
  - **`pnpm groot:setup`** added to `package.json` alongside the existing
    `groot:*` script family.
  - Updated `docs/quick-start.md` and `docs/setup-guide.md` to reference the
    new command.

### Patch Changes

- [`a7e8d26`](https://github.com/AshikNesin/groot/commit/a7e8d26bc5b336e190f51ac3efbe232e42231d65) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(setup): correct script ordering + add git repo guard

  Two robustness fixes to the setup script:

  - **Install dependencies before hooks**: the old order called `pnpm prepare`
    (→ `vp config`) before `pnpm install`, so on a fresh clone with no
    `node_modules` it would fail because `vp` wasn't installed yet. Now
    `pnpm install` runs first and auto-triggers the `prepare` lifecycle
    script, which installs hooks in one step.
  - **Fail fast if not a git repo**: clear error instead of a cryptic
    `vp config` failure when run outside a git repository.

## 1.6.0

### Minor Changes

- `c92cfd5` feat(sync): resolve package.json conflicts deterministically (never via the AI agent)
- `8c6fb5d` feat(sync): three-way merges + AI conflict resolution (groot sync v4)

## 1.5.0

### Minor Changes

- [`ad97754`](https://github.com/AshikNesin/groot/commit/ad9775432513caa316b47c8f88d366bfff2d5847) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat: pooled DB support, db:baseline recovery, and SNS body-parsing

  Three production hardening changes, each closing a silent-failure gap:

  - **Pooled database connections (`DATABASE_URL_DIRECT`)**: `prisma.config.ts`
    now routes the migrate/introspection engine at `DATABASE_URL_DIRECT` when set,
    falling back to `DATABASE_URL`. The migrate engine uses prepared statements
    and is incompatible with transaction-mode poolers (Supabase Supavisor /
    PgBouncer / RDS Proxy), which fail with "prepared statement already exists"
    or hang past platform boot timeouts. Declared in `.env.schema`; documented in
    `docs/guides/database-migrations.md`. Optional — no change for direct-Postgres
    deployments.

  - **`pnpm db:baseline` recovery script**: one-shot, idempotent command that
    brings a drifted (`db push`-managed) database into the migrate workflow —
    diffs live DB → schema, applies additive SQL only (refuses DROP / RENAME /
    ALTER COLUMN), writes the SQL for review first, marks the baseline applied,
    and verifies. Usage: `pnpm db:baseline` / `pnpm db:baseline -- --dry-run`.

  - **Restore `express.text()` + body-parser limits**: `core/server.ts` now
    registers `express.text({ type: "text/plain" })` and raises the JSON/urlencoded
    limits to 50mb. AWS SNS posts webhooks (SES inbound email, S3 events,
    CloudWatch alarms) as `Content-Type: text/plain` even when the body is JSON;
    `express.json()` skips them so `req.body` arrived as `{}` and handlers 400'd
    silently. Regression test added.

### Patch Changes

- [`16de7e3`](https://github.com/AshikNesin/groot/commit/16de7e33bbb9cc276609f75f80e76db073a5a308) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(core): reduce request logger noise and emit a single line per request
  - Suppress logs for Vite dev-server requests (/@fs/, /@vite/, /node_modules/,
    /src/ and asset extensions like .js, .css, .svg). These flooded dev logs.
  - Merge the "Incoming" and "Request completed" entries into a single log on
    `res.finish`, which halves log volume and keeps method, url, status, and
    duration in one line (`METHOD URL → STATUS in DURATION`).

## 1.4.0

### Minor Changes

- [`4b49c1b`](https://github.com/AshikNesin/groot/commit/4b49c1bb1f36effa07badcc5839ae4055aa7d989) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(storage): drop the built-in public file-sharing feature — keep the S3 core

  Same treatment as the AI cleanup. The boilerplate shipped a full public
  file-sharing product (password-protected, time-limited, access-counted links)
  layered on top of plain S3 upload/download. That's an opinionated SaaS feature
  every consumer inherited whether they needed a share-links product or not. The
  S3 file-management core is what earns its place; the sharing layer should live
  in `server/src/app/<feature>/` for apps that actually want it.

  Removed (was forcing a sharing product into the boilerplate):

  - `server/src/shared/storage/public-share.service.ts` — share create/revoke,
    JWT share tokens, bcrypt password verification, access-count incrementing,
    expiry cleanup (~250 lines).
  - `server/src/shared/storage/public-file.controller.ts` +
    `public-file.routes.ts` — the `/api/v1/public/files` surface
    (`serve`, `info`, `verify-password`).
  - `storage.controller.ts` / `storage.routes.ts` / `storage.validation.ts` —
    the `/storage/shares` CRUD endpoints and their Zod schemas
    (`createPublicShareSchema`, `listSharesForFileSchema`,
    `verifySharePasswordSchema`).
  - `storage/index.ts` — the `publicShare` / `PublicFileController` /
    `PublicFileRoutes` exports.
  - **Core leaks**: `generateShareToken` / `verifyShareToken` in `jwt.utils.ts`
    (share-only), `SHARE_ACCESS_DENIED` and `PUBLIC_DOWNLOAD_RATE_LIMIT_EXCEEDED`
    error codes, `publicFileRateLimiter`, and `config.rateLimits.publicFile`
    (schema + `config.example.yml`).
  - **DB**: `PublicFileShare` model, with a generated `drop_public_file_shares`
    migration (diffed via `prisma migrate diff`, not hand-written; the baseline
    migration is untouched).
  - **Client**: the share dialog, share hooks (`useStorageShares`,
    `useCreateShare`, `useRevokeShare`), `PublicShare` type, and the Share button
    in the Storage page.
  - Stale `/api/v1/public/files` + `/storage/shares` references across `docs/`.

  Kept (the S3 core):

  - `storage.service.ts` / `storage.controller.ts` / `storage.routes.ts` —
    plain S3 upload / download / list / delete / rename / folder ops.
  - `storage.utils.ts` (`sanitizeFileName`, `getContentType` — used by the
    remaining storage controller).
  - `storageRateLimiter` + `uploadRateLimiter`.

  > Note for consumers syncing from groot: if you built on the removed sharing
  > endpoints (`/api/v1/public/files/*`, `/storage/shares/*`), the `PublicShare*`
  > types, or `publicFileRateLimiter`, they disappear on the next `groot:sync`.
  > Move that code into your own `app/` layer before syncing. The schema/migrations
  > are never synced, so your `public_file_shares` table is untouched.

  Verified: `prisma validate` + `prisma generate` clean, `vp check` 0 errors,
  `pnpm test` 83 passing.

- [`4b49c1b`](https://github.com/AshikNesin/groot/commit/4b49c1bb1f36effa07badcc5839ae4055aa7d989) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(ai): drop the built-in AI chat/usage/conversation feature — keep only the core adapter

  The boilerplate shipped a full AI SaaS layer (chat endpoints, token-usage
  tracking, conversation persistence, a Dashboard UI) on top of the core
  `AIClient` adapter. That was over-scoped: opinionated feature code that every
  consumer inherited whether they wanted an AI chat app or not. The core adapter
  is the part that earns its place in the boilerplate — it's DB-free, route-free,
  opinion-free infrastructure, same tier as `logger`/`kv`/`storage`.

  This change removes the feature and leaves the adapter. Consumers who actually
  need chat/usage/conversations should build them in `server/src/app/<feature>/`
  using the adapter, exactly like any other feature.

  Removed (was forcing AI into the boilerplate):

  - `server/src/shared/ai/**` — chat routes, usage + conversation
    models/services/controllers, validation.
  - `client/src/core/{lib/ai-client,store/ai,types/ai}.ts` — synced "core" files
    that existed only to feed the AI UI.
  - `client/src/app/ai/**` — the Dashboard + hooks; `App.tsx` index route now
    redirects to `/todos`.
  - **DB**: `AIUsage` + `AIConversation` models and their `User` relations, with
    a generated `drop_ai_tables` migration (diffed via `prisma migrate diff`,
    not hand-written; the baseline migration is untouched).
  - **Config**: `config.ai.*` and `config.rateLimits.{ai,aiStream}` (schema,
    `config.yml`, `config.example.yml`).
  - `aiRateLimiter` / `aiStreamRateLimiter` and their error codes
    (`AI_RATE_LIMIT_EXCEEDED`, `AI_STREAM_RATE_LIMIT_EXCEEDED`).
  - Stale `/api/v1/ai` references across `docs/`, and the `shared/` directory
    comment in `AGENTS.md` (no longer lists `ai` — it lives only in `core/`).

  Kept:

  - `server/src/core/ai/**` — the `AIClient` adapter over `@mariozechner/pi-ai`
    (complete / stream / generateObject / embed).
  - `OPENAI_API_KEY` in `.env.schema`.

  > Note for consumers syncing from groot: if you built on the removed chat
  > feature, your imports (`@/shared/ai`, `@/core/lib/ai-client`,
  > `@/core/types/ai`, `@/core/store/ai`) and `/api/v1/ai` routes will go away on
  > the next `groot:sync`. Move that code into your own `app/` layer before
  > syncing. The schema/migrations are never synced, so your `ai_usage` /
  > `ai_conversations` tables are untouched.

  Verified: `prisma validate` + `prisma generate` clean, `vp check` 0 errors,
  `pnpm test` 83 passing.

### Patch Changes

- [`d024397`](https://github.com/AshikNesin/groot/commit/d0243972a6c15765143601dc7252e04ca2105099) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(db): remove the prisma:push footgun — migrate is the only schema path

  Removes the `prisma:push` (`prisma db push`) script and switches the local dev
  DB bootstrap to `prisma migrate deploy`, so `db push` is no longer the default,
  most discoverable way to apply schema changes.

  `db push` bypasses the migration history entirely: it syncs the schema to one
  database but writes nothing to `prisma/migrations/` and never touches
  `_prisma_migrations`. The result is silent divergence — dev has the new schema,
  the migrations folder is stale, and production (which runs `migrate deploy` via
  the `prestart` hook) never sees the change. This is exactly what caused the
  production login outage in a downstream consumer: a schema refactor added
  `User.name`/`User.updatedAt`, `db push` updated dev, no migration was created,
  and prod's `findUnique()` hit `P2022: Database column does not exist`.

  Changes:

  - `package.json`: remove `prisma:push`. `db push` remains reachable via the raw
    passthrough (`pnpm prisma db push`) for rare legitimate cases (throwaway
    prototyping), but it is no longer a one-word npm script a developer types by
    reflex.
  - `scripts/dev.ts`: bootstrap the local DB via `prisma migrate deploy` instead
    of `prisma db push --accept-data-loss`, so a fresh dev DB is byte-identical
    to what `prestart` produces in production.
  - `AGENTS.md`: add a "never use `prisma db push`" rule to the Conventions
    section (the process backstop), and update the commands list.
  - `docs/guides/database-migrations.md`: strengthen the DON'T rule from "in
    production" to "for schema changes (bypasses migration history)".
  - README, quick-start, setup-guide, development.md, passkey docs: replace
    stale `pnpm prisma:push` / `npx prisma db push` instructions with the
    migrate equivalents.

  Verified: `prisma migrate deploy` against a fresh database created the baseline
  tables with correct `_prisma_migrations` tracking.

- [`4b49c1b`](https://github.com/AshikNesin/groot/commit/4b49c1bb1f36effa07badcc5839ae4055aa7d989) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(config): remove the dead `features.enableNotifications` flag

  `config.features.enableNotifications` was defined in the schema, config files,
  and docs, but **read by nothing**. The notification service derives its own
  enabled state directly from env vars (`PUSHOVER_USER_KEY` +
  `PUSHOVER_API_TOKEN`), so this flag promised to control something it never did.
  Dead config lies to readers — removed it.

  Changes:

  - `server/src/core/config/config.schema.ts`: drop the `features` block.
  - `config.yml` / `config.example.yml`: remove the `features:` section.
  - `server/src/core/config/index.ts`: drop the stale doc-comment example.
  - `docs/config.md`: drop the `features.enableNotifications` settings row.
  - `tests/server/core/config/config.test.ts`: drop the `features` assertions;
    the boolean-coercion test now exercises `jobs.enabled` instead.

  Verified: `vp check` 0 errors, `pnpm test` 83 passing.

## 1.3.1

### Patch Changes

- Fix boilerplate sync patterns to match the actual ui/core/app frontend layering.

  The sync tool (`pnpm groot:sync`) and its docs referenced layout paths from
  before the frontend was split into `ui/`, `core/`, and `app/` layers. As a
  result, legitimate boilerplate files fell through to the default-skip branch
  and were never synced into child repos:

  - `client/src/core/**` (layouts, stores, hooks, lib, types, services) was
    unmatched — e.g. `client/src/core/store/ai.ts` was wrongly skipped. The dead
    patterns (`client/src/components/ui/**`, `client/src/lib/**`,
    `client/src/hooks/**`, `client/src/store/**`, `client/src/pages/**`,
    `client/src/services/**`) are removed and replaced with the real
    `client/src/ui/**` + `client/src/core/**` sync patterns and
    `client/src/app/**` skip pattern.
  - `tests/**` had no coverage, so boilerplate-mirrored tests
    (`tests/server/{core,shared}/**`, `tests/{server,client}/setup.ts`,
    `tests/client/components/ui/**`) were skipped. Added; project-local tests
    (`tests/server/app/**`, `tests/server/routes/**`, `tests/e2e/**`) are now
    explicitly skipped.
  - Only `.agents/skills/groot-sync/**` synced, so the `node`,
    `grill-me`, and `improve-codebase-architecture` skills were skipped. Broadened
    to `.agents/skills/**`.

  Docs (`.agents/skills/groot-sync/SKILL.md`, `docs/sync-guide.md`) updated to
  match. Verified via `pnpm groot:check`: all previously-skipped core/skill/test
  files now resolve to autoApply or needsReview as expected.

## 1.3.0

### Minor Changes

- `8483133` feat(env): upgrade varlock to 1.9.0, switch secrets plugin from Infisical to Doppler, and wire it into .env.schema

### Patch Changes

- `daa8ec6` refactor(ai): remove Gemini provider, leaving OpenAI as the sole built-in AI provider
- `f001b66` refactor(ai): trim built-in AI providers to OpenAI and Google (Gemini)

## 1.2.0

### Minor Changes

- `d9b038e` Rename admin auth header from `X-Admin-Auth` to `X-Admin-Auth-Key`

## 1.1.0

### Minor Changes

- `7b15a3a` ## Build: copy `server/public/` → `dist/public/`

## 1.0.2

### Patch Changes

- `e97ecc8` Use config.app.name instead of a hardcoded groot@ prefix when building the Sentry release identifier in instrument.ts.
- `65f3d9a` Reuse a clean local `~/Code/groot` checkout during `groot:sync` and `groot:upstream` instead of re-cloning the boilerplate on every run. Falls back to a fresh clone when the local checkout is missing, dirty, has a mismatched origin, or can't be fast-forwarded. Reused checkouts are never modified destructively or deleted.

All notable changes to the groot boilerplate will be documented in this file.

This changelog is automatically generated by [changesets](https://github.com/changesets/changesets).
For the pre-changesets history, see [docs/CHANGELOG.md](docs/CHANGELOG.md).

## 1.0.1

### Patch Changes

- [`f3a4cef`](https://github.com/AshikNesin/groot/commit/f3a4cef2f2f75286632dbcab941fa937626ee778) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fix CI release-notes extraction, boilerplate sync/upstream tooling, and changeset access config:
  - **release workflow:** GitHub Release notes no longer always fall back to `--generate-notes`. The `awk` range pattern matched the version header as both start and end, so it emitted only the header line and `head -n -1` stripped it, always producing empty notes. `changesets/action` is also now pinned to a commit SHA (was a floating `@v1` tag).
  - **groot sync:** `extractChangelog` no longer captures the entire changelog when `last_sync.version` is unset (commit-SHA `fromRef` had no version to anchor the stop boundary). Breaking-change detection now matches scoped conventional commits like `feat(scope)!:`. Cloning no longer hardcodes `--branch main` (detects the default branch).
  - **groot upstream:** Both clones and the PR `--base` now use the boilerplate's detected default branch instead of hardcoded `main`. `gh pr create --repo` now correctly parses SSH URLs (`ssh://git@github.com/...`, `git@github.com:...`) in addition to HTTPS.
  - **changeset config:** `access` set to `public` to match the ISC-licensed open-source intent.
- [`7f414be`](https://github.com/AshikNesin/groot/commit/7f414be9f71de04b715f83055e957d339773f366) [`f9cc070`](https://github.com/AshikNesin/groot/commit/f9cc0704b865bdfe5c87ec2a517e7ae27bca3671) Fix the Release workflow so it can actually run (the above fixes shipped, but the workflow itself had never succeeded — three stacked blockers masked each other):
  - **`pnpm/action-setup` SHA:** was pinned to a commit that doesn't exist in the repo — same 7-char prefix as `v4.0.0`, but the remainder was invalid — so the action could not be resolved and every Release run failed immediately. Pinned to the real `v4.0.0` commit.
  - **pnpm version source:** now read from `packageManager` (`pnpm@10.32.1`) instead of a `version: 10` input, which conflicted with `packageManager` and caused "Multiple versions of pnpm specified."

## 1.0.0

### Major Changes

- [#37](https://github.com/AshikNesin/groot/pull/37) [`d286b33`](https://github.com/AshikNesin/groot/commit/d286b338c0ff2408741016feb88dd3ce22c7a542) - Initial public release of the Groot starter kit: a minimal Express 5 + React 19 + Postgres boilerplate featuring JWT + Passkey (WebAuthn) auth, a CSS-variable design-token UI component system, S3-compatible file storage, pg-boss background jobs, Playwright e2e tests, and deterministic boilerplate sync/upstream tooling (`pnpm groot:sync` / `groot:upstream`).
