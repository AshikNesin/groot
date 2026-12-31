# @groot/jobs

## 4.0.1

### Patch Changes

- [#259](https://github.com/AshikNesin/groot/pull/259) [`8235a11`](https://github.com/AshikNesin/groot/commit/8235a11e7b11d0cafb8a3d969f18a230b6c9a1f7) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/core/utils/encoding.utils` exports `sha256(value)`, the SHA-256 of a string's UTF-8 bytes, and `@groot/core/errors` exports `errorMessage(error)`, which reads an `Error`'s message or any other thrown value as text. Core and jobs now call these instead of their own copies. In `@groot/ai`, the list of providers that refuse unknown fields and the Anthropic and Workers AI catalogs each have one definition, where discovery and the request path used to keep their own. No behaviour changes.

- [#252](https://github.com/AshikNesin/groot/pull/252) [`6ca4a5f`](https://github.com/AshikNesin/groot/commit/6ca4a5f65e22663111288d7a02cf185b3420a31d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The screens say less. A success toast is shown only when the result is out of sight (a saved setting, a new job, a purge count): a todo, file, passkey or key that appears, changes or leaves is its own message, and signing in or out no longer toasts. Helper lines that repeated a title are gone, buttons and dialog titles use sentence case with one name per action (`Add todo`, `New folder`, `Add job`, `Sign in`), and error toasts name what failed instead of `Error`. Todos show `1 of 3 done` in place of three pills and a status badge on each row. In Storage a file's name opens it, sizes align right, and folders are no longer tinted. Job counts of zero are not colored. Settings → Account lists the name and email once. The login page drops its dot grid, button arrows and `Welcome back`, and its default panel copy states what the starter holds. Fixes the garbled API keys description in Settings → MCP.
- Updated dependencies [[`8235a11`](https://github.com/AshikNesin/groot/commit/8235a11e7b11d0cafb8a3d969f18a230b6c9a1f7), [`6ca4a5f`](https://github.com/AshikNesin/groot/commit/6ca4a5f65e22663111288d7a02cf185b3420a31d)]:
  - @groot/core@3.1.0
  - @groot/ui@3.0.1
  - @groot/shell@4.0.1

## 4.0.0

### Major Changes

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

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** the names deprecated in jobs 3.0 are gone. Replace each:
  
  - `clearJobHandlers()` (`@groot/jobs/server`): `jobRunner.reset()` from the same module.
  - `withJobToast(action, successDescription, fallback, onSuccess)` (`@groot/jobs/client/utils`): `useAction(action, { success, fallback, onSuccess })` from `@groot/shell/lib/feedback`, then call its `run()`.
  - `JobsQueryPatch` (`@groot/jobs/client/constants`): the setters of `useJobsFilter()` from `@groot/jobs/client/useJobsFilter`.

- [#210](https://github.com/AshikNesin/groot/pull/210) [`d7e560b`](https://github.com/AshikNesin/groot/commit/d7e560bc19f9014a177080c4ce7539dcd7a6bec0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A job has one definition, `defineJob(name, schema, handler)`, which holds its name, the Zod schema of its payload and its handler. Queue it with `definition.enqueue(data)` or `definition.schedule(data, cron)`, both typed from the schema. List every definition in one `registerJobs([...])` call at boot. It throws when a loaded definition is missing, and `tests/server/jobs/registration.test.ts` finds one in a file the app never imports.
  
  **Breaking: the jobs API checks what it queues.** `POST /api/v1/jobs` and `POST /api/v1/jobs/schedule` answer `400` `JOB_NOT_REGISTERED` for a name the process did not register. Such a job used to get a `201` and wait forever. They answer `400` `JOB_PAYLOAD_INVALID` for `data` the job's schema refuses. In a process that registers jobs, retry, resume and rerun give the same two answers for the job's name and its stored payload. The dashboard's bulk re-run shows how many jobs were refused and the first reason.
  
  The worker parses the stored payload with the same schema before it calls the handler. A row that does not parse, such as one queued by an older release, is `failed` on its first run, without retries, with an error that names the field. A saved schedule whose stored payload does not parse queues a job that fails on every fire, until you replace the schedule.
  
  `addJob`, `scheduleJob` and `registerJobHandler` are deprecated. They work as before, and a job registered with `registerJobHandler` has no schema, so its payload is not checked.
  
  Upgrade a child project:
  
  1. In each `<feature>.jobs.ts`, replace `registerJobHandler(name, handler)` with `defineJob(name, schema, handler)`. A missing payload is parsed as `{}`. Give a field that was optional a `.default()` or `.optional()`, so rows and schedules without it still parse. Neither accepts a stored `null` or a string such as `"30"` for a number, and `z.strictObject()` refuses an extra field. Check the `data` in your `jobs` and `job_schedules` tables, widen the schema where needed, and replace a schedule it refuses.
  2. In `startWebApp()`, call `registerJobs([...])` once with every definition.
  3. Replace `addJob(name, data)` with `definition.enqueue(data)`, and `scheduleJob(name, data, cron)` with `definition.schedule(data, cron)`. The new lint rule R13 refuses the three old functions outside `packages/jobs` and `tests/`.
  4. A process that serves the jobs API must register every job, even one that another process runs.

### Minor Changes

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

- [#222](https://github.com/AshikNesin/groot/pull/222) [`f5c18b6`](https://github.com/AshikNesin/groot/commit/f5c18b606804ccba8df56ba1d35042d838a80262) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A feature is one declaration. `defineFeature({ name, access, base, routes, jobs, tools })` from `@groot/core/feature` says who may call a slice and names its routes, jobs and MCP tools. `createApp({ features })` mounts each one behind the guard that its `access` names: `"public"`, `"session"` or `"admin"`. Leaving out `access` is a type error. A feature, a job or an MCP tool set (`defineTools()`) that no app lists stops the boot. ADR 0008 has the reasons.
  
  The kit's slices are features too: `authFeature`, `passkeyFeature`, `storageFeature`, `appSettingsFeature`, `mcpAccountFeature`, `mcpFeature()` and `jobsFeature`. Every route answers as before. `jobRoutes` is deprecated and works as before. `Contract["base"]` is now typed `` `/${string}` ``, which `defineContract` already asked for.
  
  Nothing has to move at once. `createApp({ routes })`, every router export and `registerJobs()` still work, alone or next to `features`. The new lint rule R18 reports `routes` in a `createApp()` call and a route mounted on the app it returns. In a child project it is a warning, so `pnpm check` still passes, and the next major of `groot` makes it an error. To upgrade a child project in one step, or feature by feature:
  
  1. In `app.ts`, list the kit features you mount: `const features = [authFeature, passkeyFeature, storageFeature, …]`. Each is next to its router, such as `@groot/core/storage/storage.feature`. Pass them as `createApp({ features: [...features, mcpFeature(features, createMcpServer)] })`. Drop `MCP_OPEN_CORS_PATHS` from `openCorsPaths`, because `mcpFeature` brings it, and drop the routers from `routes(app)`.
  2. Wrap each router of your own: `export const postsFeature = defineFeature({ name: "posts", access, base: "/posts", routes })`. A router on the guarded `api` sub-app is `"session"`, and one that also ran `requireAdmin` is `"admin"`. A router mounted on `app` itself is `"public"`, with a `path` from the root in place of `base` when it is outside `/api/v1`. Name its unguarded routes in `open`. The boot error lists them, so check that each one is meant to be open before you copy it.
  3. First give each job a `defineJob()` definition, as this release's notes on typed jobs say. Then list the definitions in the feature's `jobs`, and call `registerJobs(features.flatMap((feature) => feature.jobs))`.
  4. Turn `registerPostTools(server, caller)` into `export const postTools = defineTools("posts", (server, caller) => { … })`, set it as the feature's `tools`, and drop its call in `mcp/server.ts`.
  5. Keep a router that has not moved in `routes(app)`. It is mounted before the session guard, so it needs a guard of its own. While that guard covers `/api/v1`, a request to a feature checks the session twice.

### Patch Changes

- [#213](https://github.com/AshikNesin/groot/pull/213) [`2bcf17a`](https://github.com/AshikNesin/groot/commit/2bcf17ac465e7783dc68c3535ffa5a919e1356fb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A write no longer trusts an earlier read that another request can outdate.
  
  - New `KvStore.update(key, change, ttlMs?)` changes a value based on its current one without losing a racing update. It throws if `change` returns `undefined` or a promise. `KvStore.has` is deprecated: decide with `take`, `add`, `update` or `claim`, and read with `get`.
  - Of two racing passkey sign-ins that send the same signature count, as a cloned authenticator does, one signs in. Both did.
  - A login that re-hashes an old password no longer overwrites a password changed meanwhile.
  - First-run setup inserts one account however many requests race. It used to insert each and delete the losers, and a request that stopped halfway left a second admin.
  - The loser of a race answers the right error: 409 "User with this email already exists" for one email created twice, 404 for one passkey deleted twice, and 404 for a file deleted while it is copied.
  - `enqueue` with a `singletonKey` queues the job when the holder of the key finishes meanwhile. It used to throw.
  - New lint rule R15: `pnpm check` fails when a function reads a table or kv key and then writes it, unless the write's `WHERE` checks more than the row's identity.
  
  To upgrade a child project: where R15 fires, put what the read checked in the write's `WHERE`, or add `onConflictDoNothing()` to an insert, and treat an empty `RETURNING` as "someone else got there first". Where the write does not depend on the read, disable the line with `// oxlint-disable-next-line repo/no-read-then-write -- <reason>`. "Writes that depend on a read" in `docs/guides/development.md` has the cases.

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

- [#241](https://github.com/AshikNesin/groot/pull/241) [`1ad4611`](https://github.com/AshikNesin/groot/commit/1ad46112a2f86ea5d0f43f5ea386a7ca042e7c17) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Import `StatusBadge` from `@groot/ui/status-badge` instead of the `@groot/ui` barrel in `JobDetail` and `JobsTable`.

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

- [#193](https://github.com/AshikNesin/groot/pull/193) [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - UI improvements from tiny-agents:
  
  - Browser Back closes an open dialog or command menu instead of leaving the page (`useBackToClose` in `@groot/ui/use-back-to-close`; `Dialog` takes `closeOnBack={false}` to opt out).
  - `ErrorState` takes `onRetry` for a Retry button; the Storage page shows "Couldn't load files" with Retry instead of an empty folder when the listing fails.
  - `DialogFooter` takes `start` for secondary actions on its left edge; the job dialogs keep Cancel and Save pinned in the footer while their body scrolls.
  - The command menu leads with "Best matches" (labels that start with the query) while typing.
  - Focus rings are solid (`ring-2 ring-ring`) so they meet 3:1 contrast, and `Loading…` has one spelling; `pnpm check:tokens` enforces both.
  - Dropdown menus are as wide as their items, not their trigger.
  - Concurrent `checkAuth()` calls share one `/auth/me` request.
- Updated dependencies [[`760373e`](https://github.com/AshikNesin/groot/commit/760373e8521cff359a3218af9d77bb0e731fe034), [`f813025`](https://github.com/AshikNesin/groot/commit/f813025cc74b5bd3d2fe9ed78f0c37fbaf1e90fb), [`e792241`](https://github.com/AshikNesin/groot/commit/e792241d670f50d2b367dc5a44d800be37decf8d), [`2bcf17a`](https://github.com/AshikNesin/groot/commit/2bcf17ac465e7783dc68c3535ffa5a919e1356fb), [`2367dbb`](https://github.com/AshikNesin/groot/commit/2367dbb2975c05b298659efa2823c4faa8410194), [`6d0475a`](https://github.com/AshikNesin/groot/commit/6d0475abce871f1b5a41f2d47988f532e1f604bc), [`bfec0d4`](https://github.com/AshikNesin/groot/commit/bfec0d4ec4b652b730aaffdc44d079275d90ec05), [`06d7139`](https://github.com/AshikNesin/groot/commit/06d71399eeadb8454391d5d25be5b4548c9c4691), [`73f30a7`](https://github.com/AshikNesin/groot/commit/73f30a71de7638e7c00da50cc7ee3bd1e27f69f4), [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9), [`f5c18b6`](https://github.com/AshikNesin/groot/commit/f5c18b606804ccba8df56ba1d35042d838a80262), [`98e4573`](https://github.com/AshikNesin/groot/commit/98e4573332dec3614d5c37482bfc45af96005da8), [`40af159`](https://github.com/AshikNesin/groot/commit/40af15969531f6e4797b84d1c54a6938282c0f41), [`ef665c8`](https://github.com/AshikNesin/groot/commit/ef665c87f5a4949264f80de613622d6079ac2943), [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9), [`ae56f6f`](https://github.com/AshikNesin/groot/commit/ae56f6fd4faea3eff391c835d8e6a71f4d662290), [`71d9754`](https://github.com/AshikNesin/groot/commit/71d975400c951e11dfff71b467c0c4dd9469f4a3), [`39c9c1c`](https://github.com/AshikNesin/groot/commit/39c9c1c5f2a9a3ba5d8b2203eeb6eda4df95671a), [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38), [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38), [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38), [`5cadb34`](https://github.com/AshikNesin/groot/commit/5cadb341ecf3a9f511ac3592427d5bbced46bc4b), [`73f30a7`](https://github.com/AshikNesin/groot/commit/73f30a71de7638e7c00da50cc7ee3bd1e27f69f4), [`9fd5e9e`](https://github.com/AshikNesin/groot/commit/9fd5e9ee4df1bc004712eac16613a9d31cd310ab), [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9), [`2ba972a`](https://github.com/AshikNesin/groot/commit/2ba972a54707e66a8e34a5c185e26385789a6d35)]:
  - @groot/shell@4.0.0
  - @groot/core@3.0.0
  - @groot/ui@3.0.0

## 3.2.0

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

### Patch Changes

- [#190](https://github.com/AshikNesin/groot/pull/190) [`ba7d9f5`](https://github.com/AshikNesin/groot/commit/ba7d9f56eda61bc5509d0fcf0ff3bde0b9b4a95b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(date): use dayjs for date/time arithmetic and part extraction
  
  Replace manual `Date` arithmetic (`new Date(Date.now() ± ...)`, `new Date(now.getTime() ± ...)`) and UTC date-part extraction in `@groot/core` (KV TTLs, MCP OAuth/API key expiries, ZIP MS-DOS timestamps) and `@groot/jobs` (retry delays, active job timeouts, housekeeping cutoffs) with `dayjs`, and declare `dayjs` in `@groot/jobs` dependencies.

- [#187](https://github.com/AshikNesin/groot/pull/187) [`73cbd66`](https://github.com/AshikNesin/groot/commit/73cbd6615058edb5877aa02a13cf0a902c8e5d39) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: clear React Doctor findings that have a local fix
  
  The jobs table splits its empty, error, and loading states out of the list component. The shell account menu is its own component, and the code editor keeps one empty link-range list so its extension memo is stable. A command-menu row resolves its data outside the row component. Dialog, alert dialog, tabs, tooltip, the fluid highlight, and the command menu render Motion through `m` inside `LazyMotion`. Dialog tests name the dialog with `DialogTitle`.
- Updated dependencies [[`ba7d9f5`](https://github.com/AshikNesin/groot/commit/ba7d9f56eda61bc5509d0fcf0ff3bde0b9b4a95b), [`7c139b7`](https://github.com/AshikNesin/groot/commit/7c139b75e4e0e1185d98c9870a88686ca4b2a6d2), [`1dfb13a`](https://github.com/AshikNesin/groot/commit/1dfb13aa5f8d6d8af7e5178754e7b1969a652c65), [`63e6b2c`](https://github.com/AshikNesin/groot/commit/63e6b2ca5bf6b38abe3996e84e52cfa9817e48d3), [`73cbd66`](https://github.com/AshikNesin/groot/commit/73cbd6615058edb5877aa02a13cf0a902c8e5d39), [`93e2b8b`](https://github.com/AshikNesin/groot/commit/93e2b8bfee10a6a85f4eefc4d955108ed5020bb8), [`609680b`](https://github.com/AshikNesin/groot/commit/609680b7c83a59ba6005a03814a8aee961592f51), [`e043e05`](https://github.com/AshikNesin/groot/commit/e043e051dc111145eec037d4277422c963a07680), [`ef0bba7`](https://github.com/AshikNesin/groot/commit/ef0bba79796684a570f919f6ee6dca5b0762685b), [`4484f60`](https://github.com/AshikNesin/groot/commit/4484f60845e773665bdf9ee7a2c86b5ecdc5d005)]:
  - @groot/core@2.5.0
  - @groot/shell@3.3.0
  - @groot/ui@2.0.1

## 3.1.1

### Patch Changes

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

- [`cdedcb9`](https://github.com/AshikNesin/groot/commit/cdedcb9e397c9001580936a1ba97701152b42d22) Thanks [@claude](https://github.com/claude)! - fix(core, jobs): quieter error logs, a worded passkey race, capped job logs
  
  The error handler logs 4xx errors without a stack, and the session guard's
  401 at debug (`isSessionInvalid()` in `@groot/core/session`). Registering a
  passkey is one insert on the credential's unique index, so a second or racing
  registration of the same credential gets "This passkey is already registered".
  `GET /jobs/:jobId/logs` returns at most 500 lines and takes `?limit=` up to
  that. A route's `routeBodyLimit` `onError` wording holds when an overlapping
  route without a limit makes the app's default keep a ceiling.
- Updated dependencies [[`79ccaca`](https://github.com/AshikNesin/groot/commit/79ccaca0fc84d56eae4bdfd01e4a617ad99ec7e9), [`cdedcb9`](https://github.com/AshikNesin/groot/commit/cdedcb9e397c9001580936a1ba97701152b42d22), [`5f7e28f`](https://github.com/AshikNesin/groot/commit/5f7e28f8f0eb5f84d0013f9724a93ad1a420eca4)]:
  - @groot/ui@2.0.0
  - @groot/shell@3.2.1
  - @groot/core@2.4.1

## 3.1.0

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

- [#178](https://github.com/AshikNesin/groot/pull/178) [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fixes for races between a check and the write that follows it.
  
  - **A `singletonKey` now allows one pending job, however many enqueues race.**
    The rule was only a lookup before the insert, and concurrent `addJob` calls
    interleaved around it: 50 at once produced 50 jobs. A unique index
    (`jobs_singleton_idx`, on name and key where the job is `created` or
    `active`) enforces it in the database. The migration first cancels duplicates
    a database may already hold, keeping a running job over a waiting one, else
    the earliest.
  - **`kv.get()` no longer deletes a value written while it was expiring the old
    one.** The lazy delete of an expired row now matches the expiry it read.
  - **Renaming a passkey is one statement scoped to its owner.** The ownership
    check and the update were separate, and a passkey deleted in between turned
    the rename into a `500`; it answers `404` now.

### Patch Changes

- [#173](https://github.com/AshikNesin/groot/pull/173) [`941d0fd`](https://github.com/AshikNesin/groot/commit/941d0fdc04c78614fb9ecd430b36db80e56bf6dd) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: make the remaining implicit state machines explicit, and index them all
  
  - shell: `/login` runs one sign-in at a time. While a password or passkey
    sign-in runs, its button shows that it is busy and the other method is
    disabled, so a double click no longer starts a second WebAuthn prompt (which
    the browser refuses with an error toast).
  - shell: `CodeMirrorEditor` loads as `loading`, then `ready` or `failed`. When
    its chunks fail to load (a dropped connection, or a deploy under an open
    tab) it renders a plain text field that still edits the value, where it
    used to stay blank.
  - jobs: the bulk "Rerun N" button counts and sends only the selected jobs the
    job state machine allows to re-run (completed and failed); with none it is
    disabled and says why. It used to send every selected job, and the server
    refused the rest.
  - jobs: the runner's tick is one tagged slot (`idle`, or `running` with a
    `rerun` flag) instead of two fields that had to agree. Behaviour is
    unchanged.
  - web: the Node process moves from `serving` to `draining` on the first
    SIGTERM/SIGINT. A second signal during the drain now exits at once, where it
    used to start a second shutdown that cut the first one short.
  - docs: `docs/reference/state-machines.md` lists every state machine with its
    states, the file that moves it and the test that pins it.

- [#178](https://github.com/AshikNesin/groot/pull/178) [`05e6aef`](https://github.com/AshikNesin/groot/commit/05e6aefa150ed6dba7beb5c4a77ad518089dd8d9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The jobs API has upper bounds where it had none. `retryLimit` is at most 100,
  `retryDelaySeconds` and `delaySeconds` at most a year, `priority` within
  ±1,000,000, and one bulk-rerun names at most 500 jobs (the pagination limit).
  Before, a request could schedule a job with a million retries or a delay past
  the largest valid `Date`, or rerun thousands of jobs at once. The bounds live
  in the route's Zod schema, so `addJob()` is unchanged for application code.
- Updated dependencies [[`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68), [`8fe9496`](https://github.com/AshikNesin/groot/commit/8fe949668a6a34e1710b9378683ecc03cf1ca843), [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68), [`941d0fd`](https://github.com/AshikNesin/groot/commit/941d0fdc04c78614fb9ecd430b36db80e56bf6dd), [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68), [`66f6efb`](https://github.com/AshikNesin/groot/commit/66f6efb5c9af1c643025dc566ff5fc8e67037713), [`651e710`](https://github.com/AshikNesin/groot/commit/651e71005e9a9b2abc510b0a95b37611015b692d), [`23f14f6`](https://github.com/AshikNesin/groot/commit/23f14f6b843093bd06521bde13cbf592aee4127b), [`05e6aef`](https://github.com/AshikNesin/groot/commit/05e6aefa150ed6dba7beb5c4a77ad518089dd8d9), [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68)]:
  - @groot/core@2.4.0
  - @groot/shell@3.2.0
  - @groot/ui@1.3.1

## 3.0.1

### Patch Changes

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
- Updated dependencies [[`3717cbe`](https://github.com/AshikNesin/groot/commit/3717cbe2237c3fe2c980496561dd31dbf42a5668), [`5602ce2`](https://github.com/AshikNesin/groot/commit/5602ce274942bf678317547e339d15ac24cf58a9)]:
  - @groot/core@2.3.0
  - @groot/shell@3.1.0

## 3.0.0

### Major Changes

- [#165](https://github.com/AshikNesin/groot/pull/165) [`2479a3d`](https://github.com/AshikNesin/groot/commit/2479a3d61d3555c78aa75347d610cec77a106ecf) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(jobs): the jobs list filter behind one interface, with server-side search
  
  - **`useJobsFilter()`** (new `@groot/jobs/client/useJobsFilter`) owns the
    list's URL params (`?state&queue&search&datePreset&page`). Its intent
    setters (`setState`, `setQueue`, `setSearch`, `setPreset`, `clear`) go back
    to the first page; `goToPage` pages. `listParams()` maps the filter to the
    list endpoint's params, and `filterKey` changes with the filter and the page
    (`Jobs` keys `JobsTable` on it to clear the row selection).
  - **Date presets are stored by name.** `?datePreset=today` used to be written
    with the absolute dates of the day it was clicked, so a shared link went
    stale; the preset is now resolved when the query runs. Old `startDate` and
    `endDate` URL params are ignored.
  - **Search runs on the server.** `GET /api/v1/jobs` takes `search` (a
    substring of the job's name or id, case-insensitive; `getJobs()` takes it as
    an option), so a search pages through every match and `total` counts them
    all. It used to filter only the 50 rows of the current page and report that
    page's matches as the total.
  - **Changed props.** `JobsStats` and `JobsFilters` take `filter` (from
    `useJobsFilter()`), and `JobsTable` takes `state`, `page` and `onPage` in
    place of `queryParams` and `setQueryParams`. `useJobs()` returns `filter`
    in place of `queryParams`, `setQueryParams`, `handlePresetChange`,
    `handleClearFilters`, `activeSecondaryTab` and `hasActiveFilters` (all on
    the filter now). `JobsQueryPatch` (`@groot/jobs/client/constants`) is
    deprecated and removed in the next major.

### Minor Changes

- [#165](https://github.com/AshikNesin/groot/pull/165) [`c6fffd9`](https://github.com/AshikNesin/groot/commit/c6fffd9d63951f916dec196228137b43af47b56a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(jobs): one transitions module and one runner
  
  - New `@groot/jobs/server/transitions`: `enqueue(spec)` is the only insert into
    `jobs` (used by `addJob()`, schedule fires and `rerun`), and
    `apply(job | jobId, event)` runs each lifecycle action and tick outcome as one
    compare-and-set `UPDATE … RETURNING`. It owns the not-found
    (`JOB_NOT_FOUND`) and wrong-state (`400`, now with code
    `JOB_ACTION_NOT_ALLOWED`) errors, and `getJobById` (re-exported from
    `queries`).
  - One retry policy: a job that times out while `active` now backs off like a
    handler failure (`runAt = now + retryDelay × 2^retryCount`), logs
    "Job <name> timed out" to `job_logs` and calls `reportError()`. Before, it was
    retried immediately with no log line and no report. A failure is reported
    only by the writer whose compare-and-set wins.
  - Every transition that lands a job in `created` and due nudges the inline tick,
    so `resumeJob()` (and `rerunJob()`, a schedule fire, a zero-delay retry) now
    runs promptly on Workers instead of waiting for the next cron fire.
  - Tick outcomes are guarded by the claim's `startedAt` too, so a run that
    outlived its timeout cannot overwrite the attempt that replaced it.
  - New `JobRunner` / `jobRunner` in `@groot/jobs/server/tick` owns the handler
    registry, the in-flight tick and its re-run request, the poll timer and the
    housekeeping schedule; `jobRunner.reset()` gives tests fresh state.
    `worker.ts` is now functions over it, and `worker.ts` and `tick.ts` no longer
    import each other.
  - Deprecated: `clearJobHandlers()`; use `jobRunner.reset()`.

- [#165](https://github.com/AshikNesin/groot/pull/165) [`3541799`](https://github.com/AshikNesin/groot/commit/35417995eefbaddbd0f8bc3b0591b8c3c20f8818) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(shell): one mutation-feedback module, `@groot/shell/lib/feedback`
  
  Four idioms for "run, toast, invalidate" worded the same failure four ways:
  a fixed "Unable to update setting" hid "Invalid JSON format", the jobs
  dashboard showed "Bad Gateway", "Failed to fetch" or a raw `SyntaxError`, and
  WebAuthn errors were worded twice. Now:
  
  - `describeError(error, fallback)` words every failure once: the server's
    envelope message (`ApiError.fromServer`), an offline sentence for a request
    that never left (`NetworkError`, which `apiClient` now throws, or a `fetch`
    `TypeError`), a row of the one WebAuthn table (`WEBAUTHN_MESSAGES`,
    `describeWebAuthnError`), the message of a plain `Error` the action threw,
    else the fallback.
  - `useAction(action, { confirm?, success?, errorTitle?, fallback, invalidate?, onSuccess? })`
    returns `{ run, isPending }`: it confirms, runs once at a time, toasts and
    awaits the invalidations. `toastError` and `toastSuccess` are the toasts on
    their own.
  - `PasskeyManager`, the settings page, the jobs dashboard (`useJobActions`,
    `AddJobDialog`, `ScheduleJobDialog`, `ScheduledJobsPanel`) and the Todos
    reference page use it. `useJobActions()` also returns `isPending`.
  - `loginErrorDescription` is a 401 wrapper over `describeError`; a status-line
    `ApiError` (not from the server) now reads as the fallback.
  - New `parseJobData(text)` in `@groot/jobs/client/utils` refuses a payload
    that is not JSON with a sentence.
  - Deprecated: `useToastMutation` and `withJobToast`; both keep working and
    now word errors with `describeError`.

### Patch Changes

- [#165](https://github.com/AshikNesin/groot/pull/165) [`f44c850`](https://github.com/AshikNesin/groot/commit/f44c850f3f632ca54c01f6e265c643020ccfe4f8) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(core): `KvStore.take` and `KvStore.claim`, single-statement consume and claim
  
  - **`take(key)`** deletes a live entry and returns its value in one
    `DELETE … RETURNING` (`undefined` when missing or expired). Of any number of
    concurrent `take`s of one key, exactly one gets the value.
  - **`claim(key, intervalMs)`** is one compare-and-set upsert that returns
    `true` for at most one caller per interval, across processes and Workers
    isolates. The value is the claim time in epoch ms; the row expires with the
    claim.
  - **Fix: passkey challenge replay.** Verification consumed a challenge with
    `has()` then `delete()`, so two concurrent verifications of one challenge
    could both pass. It now uses `take`.
  - `@groot/jobs`: the tick's housekeeping slot is claimed with `kv.claim`
    instead of a hand-written upsert on the `kv` table. The key and value format
    (`jobs:housekeeping:lastRunAt`, epoch ms) are unchanged, so existing rows
    keep working.
- Updated dependencies [[`b3039be`](https://github.com/AshikNesin/groot/commit/b3039befd01979bcdc9f655fcf41e55a47a8e879), [`d9fcc26`](https://github.com/AshikNesin/groot/commit/d9fcc26278342e6ae725c6cda497400782548715), [`f44c850`](https://github.com/AshikNesin/groot/commit/f44c850f3f632ca54c01f6e265c643020ccfe4f8), [`3541799`](https://github.com/AshikNesin/groot/commit/35417995eefbaddbd0f8bc3b0591b8c3c20f8818), [`82718e6`](https://github.com/AshikNesin/groot/commit/82718e6c579bae0269f16d42f4e2a74c4ecdde3b), [`1abd148`](https://github.com/AshikNesin/groot/commit/1abd148fc59353dbc4b3f629af9449ec1eb25896), [`f4022b4`](https://github.com/AshikNesin/groot/commit/f4022b454292fa768d71aea5efd1a496501dfc57), [`494007f`](https://github.com/AshikNesin/groot/commit/494007f804a7ad3c83c2413b2222b1bc9d0b59ac), [`090e53c`](https://github.com/AshikNesin/groot/commit/090e53cd85acbd6cd9f755c96ead35b4d559596f), [`d58c2a8`](https://github.com/AshikNesin/groot/commit/d58c2a833a71bf8047b257f9bc9e9336a3cebd80)]:
  - @groot/shell@3.0.0
  - @groot/core@2.2.0
  - @groot/ui@1.3.0

## 2.0.2

### Patch Changes

- [#157](https://github.com/AshikNesin/groot/pull/157) [`c8f5658`](https://github.com/AshikNesin/groot/commit/c8f5658823f7a83fa42e640e4279be161d2df18c) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(jobs): croner 11, so `?` in a schedule no longer fires every day
  
  croner 10 read `?` in the day-of-month or day-of-week field as `*`, so a
  schedule like `0 0 ? * MON` ran daily. croner 11 reads it as "no constraint on
  this field", and the job runs on Mondays only. Fixed-time schedules in a
  daylight-saving spring-forward gap now run at the first valid time after the
  gap (`30 2 * * *` runs at 3:00, not 3:30). `nextCronRun()` still never returns
  the instant it starts from; new tests pin both behaviours.

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): take the latest compatible releases
  
  Vite+ 1.5 with Vitest 5.1, hono 4.13, jose 6.2.15, motion 14.10, Tailwind
  4.3.5, wrangler 4.158 and jsdom 31. `@earendil-works/pi-ai` stays at 1.4.0:
  1.5.0 drops `Type`, `TSchema` and `Static` from its `compat` entry, which
  `@groot/ai` imports.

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
- Updated dependencies [[`4fda966`](https://github.com/AshikNesin/groot/commit/4fda966725221f125ccac8eaa4552dfdea5384e5), [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9), [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9), [`56dfce8`](https://github.com/AshikNesin/groot/commit/56dfce84d94dae5abb15646fa6067c193beef38f), [`b2ecb45`](https://github.com/AshikNesin/groot/commit/b2ecb452ac2ee6429a6d4c9b460a5df45b7b4a27), [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9), [`bd42693`](https://github.com/AshikNesin/groot/commit/bd426933e3274957888307f580b9949aa9ca6ffb), [`6e83765`](https://github.com/AshikNesin/groot/commit/6e83765462d2d7cab627c572fc20092f073859ba)]:
  - @groot/shell@2.2.0
  - @groot/core@2.1.1
  - @groot/ui@1.2.0

## 2.0.1

### Patch Changes

- Updated dependencies [[`b1661dd`](https://github.com/AshikNesin/groot/commit/b1661dd7e885d4a1ba3f64f6297032f6a2516c85), [`0bbf92f`](https://github.com/AshikNesin/groot/commit/0bbf92f21c56d4f7c8a0a874782a6787b8b83f53), [`4a97dbe`](https://github.com/AshikNesin/groot/commit/4a97dbef479531c72e160a000c2af0a214225ccb), [`1faa763`](https://github.com/AshikNesin/groot/commit/1faa7639c5a63dbb75f53b7006b9d551d78f845c)]:
  - @groot/shell@2.1.0
  - @groot/core@2.1.0
  - @groot/ui@1.1.0

## 2.0.0

### Major Changes

- [`28e8bd3`](https://github.com/AshikNesin/groot/commit/28e8bd3a8a45f12ce9474f6dd76b3396603cdcaa) Thanks [@AshikNesin](https://github.com/AshikNesin)! - One HTTP-error module: `packages/core/src/errors` collapsed from six files into one `index.ts` holding `HttpError`, the `Boom` factories, the SQLite constraint mapping, the thrown-value normalisation and the error-reporting seam.

  - **Breaking:** unused `Boom` factories removed (`paymentRequired`, `methodNotAllowed`, `notAcceptable`, `clientTimeout`, `gone`, `teapot`, `locked`, `illegal`, `internal`, `notImplemented`, `gatewayTimeout`). `Boom.boomify(err, { statusCode })` covers arbitrary statuses.
  - **Breaking:** the object-form `BoomOptions` overload is gone; factories take `(message?, data?, code?)` and `code` is now any string, not just `ErrorCodeValue`.
  - **Breaking:** `HttpError.isServer` removed (no readers); use `statusCode >= 500`.
  - **Breaking:** `ErrorCode` keeps only the codes core itself uses (`VALIDATION_ERROR`, `NOT_FOUND`, `RATE_LIMIT_EXCEEDED`, `UPLOAD_RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`); the `ErrorCodeEnum`/`ErrorCodeKey` aliases and `isDbConstraintError` are removed. The job-domain codes (`JOB_NOT_FOUND`, `JOB_NAME_INVALID`, `JOB_SCHEDULE_VALIDATION_ERROR`) moved from core into `@groot/jobs` as plain string codes.
  - `toHttpError` is now the single normaliser the error handler uses: `HttpError` passes through, SQLite constraints map to 409/400, Hono's `HTTPException` keeps its status, anything else becomes a 500. `reportError`/`setErrorReporter` are unchanged.

  Migration: replace removed factories with the nearest kept one or `boomify`; pass domain codes as string literals.

- [`279f1ae`](https://github.com/AshikNesin/groot/commit/279f1aebbf52b4a1d25ecee2815c6da02a05d9a6) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Jobs dead-code removal.

  - **Removed routes**: `GET /api/v1/jobs/status/failed` and `GET /api/v1/jobs/state/:state`. Both duplicated the list endpoint: use `GET /api/v1/jobs?state=failed` (and `limit`/`offset`). `DELETE /api/v1/jobs/state/:state` (purge) stays.
  - **Removed server exports**: `getFailedJobs`, `getJobsByState`, `jobConfig` (read `config.jobs` from `@groot/core/config`), `workersRunning` (`startWorkers`/`stopWorkers` are the lifecycle), and the inferred `CreateJobDTO`/`ScheduleJobDTO` types (the `createJobSchema`/`scheduleJobSchema` validators stay).
  - **Removed client exports**: `JobDataView` and the `JobsProvider` / `useJobDataLink` / `LinkResolver` / `LinkResolution` link-resolution context, with their subpaths. `JobJsonBlock` no longer takes part in link resolution — it renders the payload as plain pretty-printed JSON, so it loses its `stringifyWithLinks` export and the offset bookkeeping behind it.
  - `JobOverview` uses the shared `formatDuration` from `@groot/shell/lib/utils`; `@groot/jobs` no longer depends on `dayjs`.
  - **Removed tests**: `tests/server/jobs/constants.test.ts` and `validation.test.ts`; their unique assertions (the state list, `?state=` validation, limit/offset and `retryLimit` coercion) moved into `queue.test.ts` and `routes.test.ts`.

- [`7d0e3ea`](https://github.com/AshikNesin/groot/commit/7d0e3eaefdb72c98948417eebda8db149e5f2d81) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Each jobs dialog owns its draft. `useJobs()` used to hold 16 pieces of state, 13 of them dialog drafts that `Jobs` passed back down as about 26 props. It now holds only the list: URL filters, the page of jobs and the row selection.

  - **Removed `EditScheduledJobDialog`** (and its `@groot/jobs/client/components/EditScheduledJobDialog` subpath). `ScheduleJobDialog` does both jobs: `<ScheduleJobDialog />` creates a schedule and `<ScheduleJobDialog schedule={row} trigger={…} />` edits one. When editing, the name is fixed and the timezone is kept.
  - **Removed `editScheduledJob()`, `PUT /api/v1/jobs/schedule/:jobName`, `jobsApi.editScheduledJob` and `editScheduledJobSchema`/`EditScheduledJobDTO`.** Schedules are keyed by name and an edit could not rename, so `scheduleJob()` / `POST /schedule` with the same `jobName` already did the same thing. It keeps `lastRunAt`, so an edit does not re-fire a run that was already made. One difference: an edit of a schedule that was deleted in the meantime now recreates it instead of answering 404.
  - **Self-contained components**: `AddJobDialog`, `ScheduleJobDialog` (only `schedule?` and `trigger?`), `ScheduledJobsPanel` (no props) and `JobTypeSelect` (`{ id, value, onChange, disabled? }`) load, submit, toast and invalidate on their own. `JobsStats` takes `{ activeState, onSelectState }` and loads its own stats. `JobsFilters` loads job names itself and drops `availableJobs`, `queueSearch` and `setQueueSearch`. `JobsTable` takes `clearSelection` in place of `handleBulkRerun`/`handlePurge`.
  - **`useJobs()`** no longer returns `stats`, `statsLoading`, `scheduledJobs`, `scheduledLoading`, `availableJobs`, `refreshing`, `queueSearch`, `handleRefresh`, `handlePurge`, `handleBulkRerun`, `openEditScheduledDialog`, `handleCancelScheduledJob`, `pageSize`, or any `addJob*`, `newJob*`, `scheduleJob*`, `scheduled*` or `editScheduled*` field. Its module is now `useJobs.ts`, still at the same subpath.
  - **New `@groot/jobs/client/queries`**: `jobsKeys` (React Query keys, all under `["jobs"]`), `JOBS_STALE_TIME`, `useJobStats()`, `useAvailableJobs()` and `useScheduledJobs()`. `jobsKeys` moved here from `@groot/jobs/client/constants`.
  - **`useJobActions()`** also returns `rerunMany(jobIds)` and `purge(state)`, both with confirmation. `stateLabel(state)` is exported from `@groot/jobs/client/constants`. `JobTypeDialogFields` is removed.
  - **New `JobDataEditor`** (`@groot/jobs/client/components/JobDataEditor`): the CodeMirror JSON editor that the add and schedule dialogs share. The schedule dialog used a plain textarea before.

- [`ec352a0`](https://github.com/AshikNesin/groot/commit/ec352a069f40a5b20a0863e5fc5cd5940d585e48) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A job is identified by its id. `queueName` (a pg-boss leftover) is gone: the id is already a uuid primary key, so routes and the queue functions take it alone.

  - **Routes**: `GET|DELETE /api/v1/jobs/:jobId`, `POST /:jobId/retry|cancel|resume|rerun`, `GET /:jobId/logs` (were `/:queueName/:jobId/…`). `POST /bulk-rerun` takes `{ jobIds: string[] }` and answers `[{ jobId, success, newJobId?, error? }]`. `POST /:jobId/rerun` answers `{ newJobId }` (no more `queueName`).
  - **Queue functions**: `retryJob`, `cancelJob`, `resumeJob`, `rerunJob`, `deleteJob` now take a `jobId: string` in place of `{ queueName, jobId }`; `rerunJobs(ids: string[])` in place of `RerunJobOptions[]`; `getJobById(jobId)`. The `RerunJobOptions` type is removed; `BulkRerunResult` is keyed by `jobId`.
  - **`jobsApi`**: every job method takes `jobId` alone; `rerunJobs(jobIds: string[])`.
  - **Reserved job names are gone**: no route uses a name as a path segment any more, so names like `stats` or `schedule` are fine. `@groot/jobs/server/constants` and `isReservedQueueName`/`RESERVED_QUEUE_NAMES` are removed; `registerJobHandler` no longer rejects them.
  - **Dashboard**: the detail page lives at `/jobs/:jobId` (was `/jobs/:queueName/:jobId`), and row selection is a `Set` of job ids owned by `JobsTable` (no more JSON-stringified keys built in three places). `useJobs()` no longer returns `selectedJobs`, `toggleJobSelection`, `toggleSelectAll` or `clearSelection`; `JobsTable` no longer takes them. `JobsTable` renders one accessible table for all screen sizes: each row is a `row` named `Job <name> (<short id>)` with a `Select job …` checkbox, an `Actions for job …` menu and a `View details for job …` link. The shared `JOBS_PAGE_SIZE` lives in `@groot/jobs/client/constants` (`useJobs`'s unread `pageSize` is removed).

- [`0e4b35a`](https://github.com/AshikNesin/groot/commit/0e4b35ac1d7c0b935e79bff504a3cb5faed03158) Thanks [@AshikNesin](https://github.com/AshikNesin)! - One job lifecycle module. Which action is allowed from which state now lives in `@groot/jobs/lifecycle`, and the queue, the jobs table and the job detail page all read it, so the buttons and the server rules cannot drift.

  - **New `@groot/jobs/lifecycle`**: `JOB_STATES`, `JobState`, `VALID_JOB_STATES`, `isValidJobState`, `isTerminalJobState`, `JobAction`, `JOB_ACTIONS`, `canApplyJobAction(action, state)` and `allowedJobActions(state)`. Runtime-neutral, so both server and client import it. `@groot/jobs/server` re-exports it.
  - **Moved**: `JOB_STATES`, `VALID_JOB_STATES`, `isValidJobState` and `JobState` left `@groot/jobs/server/constants`. Import them from `@groot/jobs/lifecycle` or `@groot/jobs/server`.
  - **No lost updates**: `retryJob`, `cancelJob` and `resumeJob` are single compare-and-set updates (`WHERE id = ? AND state IN (…)`), and `deleteJob` is a single `DELETE … RETURNING`. A cancel that reaches a job the tick already completed no longer overwrites it. The status codes stay the same: 404 `JOB_NOT_FOUND` for an unknown job, 400 for a disallowed state. The 400 message is now `Cannot <action> a <state> job (allowed from: …)`.
  - **Rerun is for finished jobs**: `rerunJob` (and each entry of `POST /bulk-rerun`) accepts only `completed` or `failed` jobs, which matches what the dashboard offers.
  - **`useJobActions()`** (`@groot/jobs/client/useJobActions`) runs an action with the standard toast, the delete confirmation (now on the jobs table too, with the same wording as the detail page) and query invalidation. `JobActions` takes `{ job, onDeleted? }` in place of `state` plus five callbacks. `JobsTable` drops `onRetry`, `onRerun`, `onResume`, `onCancel` and `onDelete`. `useJobs()` no longer returns `handleRetry`, `handleRerun`, `handleResume`, `handleCancel` or `handleDelete`.
  - **`useJobDetail()`** returns `{ job, logs, loading, error }`. Run actions through `useJobActions()` or `<JobActions job={job} />`. It fetches the logs right away (they used to wait 2 s for the first poll), then polls the job and its logs every 2 s while the job is `created` or `active`, and stops once the job finishes. Before, logs polled forever and the job status went stale. The module is now `useJobDetail.ts`, still at the same subpath.

### Minor Changes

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

- [`b3a2a21`](https://github.com/AshikNesin/groot/commit/b3a2a210251e7557517804feda498a711591eeb8) Thanks [@AshikNesin](https://github.com/AshikNesin)! - One wire-type source per slice: the server publishes its JSON response types once, and clients import them type-only (erased at build) instead of hand-copying shapes that drift.

  - **`@groot/jobs`**: new `@groot/jobs/server/wire-types` — `Job`, `JobSchedule`, `JobLog`, `JobStats`, `BulkRerunResult`, derived from the schema rows with every timestamp as an ISO string. `@groot/jobs/client/types` re-exports them under the same names, so existing imports keep working.
  - **`@groot/core`**: `SessionUser` (`auth.schema`), `PasskeySummary` with string dates (`passkey.schema`), `FileInfo` with a string `lastModified` plus `UploadFilesResult` (`storage.schema`) and `AppSetting` (`app-settings.schema`) are the single sources, each declared in a zod-only leaf so the client's type graph never pulls in server modules. The passkey service now serialises dates itself, matching what JSON always sent; the service modules re-export their wire types for server-side importers.
  - **`@groot/shell`**: local copies removed — `useStorage`'s `StorageFile`/`UploadResult`, `store/auth`'s `SessionUser`, `services/passkey`'s `Passkey` and `useAppSettings`' `AppSetting` are now aliases of the core types. `@groot/shell` gains a (type-only) `@groot/core` dependency.

  `AGENTS.md` documents the rule: type-only imports across the client/server boundary are allowed for wire types; each slice publishes them once, in a web-neutral leaf module, with dates as ISO strings.

### Patch Changes

- [`2861fa1`](https://github.com/AshikNesin/groot/commit/2861fa1b43fc745c4a83117d75587ecfcfb5df47) Thanks [@AshikNesin](https://github.com/AshikNesin)! - One logger module: `packages/core/src/logger` collapsed from five files into one `index.ts` holding the logger, levels, breadcrumbs, the performance helper and two seams — a per-child **record sink** (`child(bindings, { sink })`, inherited by grandchildren) and the process-wide **scrubber** (`setScrubber`/`scrubValue`/`scrubText`) that runs every field and message through the app's secret redaction before anything is written.

  - **Breaking:** `createRequestLogger`, `logBusinessEvent`, `clearBreadcrumbs`, `sanitizeRequestBody` and the `RequestDescriptor`/`LogBusinessEventOptions` types are removed. The request-logger middleware builds its child logger inline (`reqId`, `method`, `url`, `userAgent`, `ip` bindings unchanged); a failed request now logs one error line plus the request line instead of three.
  - The jobs logger is now a core child logger with a persistence sink: `createJobLogger({ jobId, jobName, additionalContext })` and `flushJobLogs()` keep their signatures, argument handling and scrubbing come from core. Sinks fire regardless of the global console level (a `silent` console still leaves a job trail); rows are filtered by the sink, not the level.

- [`1f59d1b`](https://github.com/AshikNesin/groot/commit/1f59d1b2190274f9a9cc362049e3ea4b29f26977) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Jobs dashboard fixes: cancelling a schedule URL-encodes the job name; the stats tiles show their state colours; a failed background poll keeps showing the loaded job instead of "Job Not Found"; persisted `fatal` log rows render as errors; the Add Job button is disabled while the request is in flight, so a double click no longer enqueues the job twice.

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

- Updated dependencies [[`5fe5d03`](https://github.com/AshikNesin/groot/commit/5fe5d0367001c380b64b4b0ed9583ba7cc0123ee), [`1a38cc2`](https://github.com/AshikNesin/groot/commit/1a38cc221122ba029a6820bcab9ea7f3ca9f402b), [`df27e7b`](https://github.com/AshikNesin/groot/commit/df27e7b99478ad44ee400f69ebd523d23a1ff404), [`a7a0f17`](https://github.com/AshikNesin/groot/commit/a7a0f1739e0de3e8b4770f81033f69cc1ef51863), [`e0a63a9`](https://github.com/AshikNesin/groot/commit/e0a63a9b46d73c1eaadee94280c12fc5f2c5b014), [`28e8bd3`](https://github.com/AshikNesin/groot/commit/28e8bd3a8a45f12ce9474f6dd76b3396603cdcaa), [`1f33ccc`](https://github.com/AshikNesin/groot/commit/1f33cccf00d1074e350194cdb03350fc4544b011), [`0eff25d`](https://github.com/AshikNesin/groot/commit/0eff25daff7315a63e28af7e419e13beac5e7ac9), [`2861fa1`](https://github.com/AshikNesin/groot/commit/2861fa1b43fc745c4a83117d75587ecfcfb5df47), [`9613dad`](https://github.com/AshikNesin/groot/commit/9613dad11d403526d08492a74b3b0546bda1c34e), [`869db96`](https://github.com/AshikNesin/groot/commit/869db96397cac115b16c05c4a4e4bf2cbfd5a1cc), [`1f59d1b`](https://github.com/AshikNesin/groot/commit/1f59d1b2190274f9a9cc362049e3ea4b29f26977), [`1f59d1b`](https://github.com/AshikNesin/groot/commit/1f59d1b2190274f9a9cc362049e3ea4b29f26977), [`a17ed96`](https://github.com/AshikNesin/groot/commit/a17ed960618f9e4bc38a57d4e8dd3f14bd16e0d7), [`cac0a3f`](https://github.com/AshikNesin/groot/commit/cac0a3f0222efb6c4442185f7bd51e05252b12c0), [`507b6dd`](https://github.com/AshikNesin/groot/commit/507b6dd55f5a3a3a26468e49fae970e7d87406c1), [`8532dc0`](https://github.com/AshikNesin/groot/commit/8532dc003cce91cc872b4a2508e5f5f5c7fc4529), [`f6a363f`](https://github.com/AshikNesin/groot/commit/f6a363f2d968f893756c723aa7abc4a172d4791f), [`becdce4`](https://github.com/AshikNesin/groot/commit/becdce4363122d09dd588cbb8eea3806be8c8ea7), [`29c96e1`](https://github.com/AshikNesin/groot/commit/29c96e120320efe5da8d04bfa75caaeb97a9409a), [`b3a2a21`](https://github.com/AshikNesin/groot/commit/b3a2a210251e7557517804feda498a711591eeb8)]:
  - @groot/shell@2.0.0
  - @groot/ui@1.0.0
  - @groot/core@2.0.0

## 1.0.1

### Patch Changes

- [#140](https://github.com/AshikNesin/groot/pull/140) [`68254db`](https://github.com/AshikNesin/groot/commit/68254db6c9f7f4378a93cb8f5c89746877295bb2) Thanks [@AshikNesin](https://github.com/AshikNesin)! - New default look: a warm monochrome theme, ported from tiny-agents, applied consistently across every primitive and page. Every app that syncs `packages/**` picks it up, so review your pages after syncing. The rules are in `docs/features/dls.md` ("Shape and size").

  - **Theme tokens** (`@groot/shell` `index.css`): off-white / near-black surfaces with a faint warm cast, foreground-derived hairline borders, an achromatic primary, and a larger `--radius` (0.75rem). In dark mode `--muted` and `--secondary` sit one step above `--card`, so hover and selected fills show on cards. The sidebar tokens now hold real values (the sidebar uses them). Each theme sets `color-scheme`, the body uses `100dvh`, and scrollbars get a quiet thumb. CodeMirror's background, gutter and active line follow the tokens.
  - **One control scale** (`@groot/ui`): `Button`, `Input`, `SelectTrigger`, `InputGroup` and `TabsList` share heights (`sm` h-7, default h-9, `lg` h-10) and are `rounded-xl` at every size. `Button` default is h-9, `lg` h-10, `icon` size-9, `icon-lg` size-10; `Input` and `InputGroup` are h-9. Outline buttons are transparent, so they take the surface they sit on.
  - **Surfaces**: `Card` `rounded-2xl`. `Dialog` and `AlertDialog` (and so `useConfirm`) are viewport-capped flex columns, `rounded-3xl` with `p-6`, over a `bg-black/40` backdrop without blur; their footers drop the grey band and negative margins, so drop any compensating spacing. New `DialogBody` scrolls tall content between a pinned header and footer. Dropdown menus and the select menu are `rounded-xl` with `rounded-lg`, roomier items; the command palette uses the dialog radius; tooltips `rounded-lg`; `Alert` `rounded-xl`; toasts `rounded-xl`.
  - **Toasts follow the theme**: `Toaster` reads the `dark` class on `<html>`, so rich-color toasts are no longer light on a dark page.
  - **Contrast**: destructive text on `Badge` and `StatusBadge` mixes in the foreground so it reaches 4.5:1 on its red tint.
  - `GrootUIProvider` takes a `toaster` prop (sonner `ToasterProps`, e.g. `position`).
  - **Shell chrome**: `SidebarNav` uses the sidebar tokens, a hairline border and `h-9 rounded-xl` rows; the collapsed rail now keeps search and the account menu. The page background is `bg-background` instead of `bg-muted/40`, and the mobile top bar is opaque. Settings search, list rows, the new-setting form and the JSON editor frame follow the control scale; the storage table frame matches `Card`. `ThemeMenu` is exported from `@groot/shell/components/Layout`.
  - **`@groot/jobs`**: page-header and job-detail actions use the default size; the filter toolbar (tabs, search, Queue, Date) is one height; the job type picker looks like a select; job dialogs scroll their forms in `DialogBody`; JSON, log and error blocks are `rounded-xl`.

- Updated dependencies [[`68254db`](https://github.com/AshikNesin/groot/commit/68254db6c9f7f4378a93cb8f5c89746877295bb2)]:
  - @groot/shell@1.1.0
  - @groot/ui@0.8.0

## 1.0.0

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

### Patch Changes

- Updated dependencies [[`c1e5177`](https://github.com/AshikNesin/groot/commit/c1e5177f72bce07990e72f6678a210b62005d472), [`b89d44b`](https://github.com/AshikNesin/groot/commit/b89d44b150dea6c256cf1c8331f5d5792d0ffd4d), [`6002a46`](https://github.com/AshikNesin/groot/commit/6002a46dabe53ab067472cfa03862d18e1d9fcdc), [`c1fdac9`](https://github.com/AshikNesin/groot/commit/c1fdac9cc529d7292d9694b79b9b1fbc48df766a), [`1ae96c1`](https://github.com/AshikNesin/groot/commit/1ae96c1e85afd0c0d2562958589b2ee2f08bacf8), [`6209997`](https://github.com/AshikNesin/groot/commit/620999778ed329ee20b55f810f80b368db158dd4), [`8ab9eee`](https://github.com/AshikNesin/groot/commit/8ab9eeee9b3029330f8f70d06e6cf31b3f3eb42f), [`191f6a6`](https://github.com/AshikNesin/groot/commit/191f6a6ea0efe632f8bf8fc3221f81ab01e9d0c9)]:
  - @groot/shell@1.0.0
  - @groot/core@1.0.0
  - @groot/ui@0.7.3

## 0.9.4

### Patch Changes

- [`129a729`](https://github.com/AshikNesin/groot/commit/129a729d3c658c6ff121a50a3741f2e2cb5ec27e) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Import `PageLayout`/`Section` from their own files instead of the `components/layout` barrel. On case-insensitive filesystems (macOS) `@groot/shell/components/layout` resolved to `Layout.tsx`, which broke the dev server and typecheck.

- Updated dependencies [[`2c06f72`](https://github.com/AshikNesin/groot/commit/2c06f72266b4edf9a9eaa35a1ad3814155d6d730), [`aba55a5`](https://github.com/AshikNesin/groot/commit/aba55a5205f5c05137f1203af639f8b2e5dcd108), [`7b86607`](https://github.com/AshikNesin/groot/commit/7b86607a4147a66373e1e5c3b8457d81e25a50e6), [`72ce54c`](https://github.com/AshikNesin/groot/commit/72ce54c32d03c89018fddb5487b4b64662953d2c), [`ae93587`](https://github.com/AshikNesin/groot/commit/ae93587bec63fcdab1f0885e92ff7b990294802d), [`9afae1d`](https://github.com/AshikNesin/groot/commit/9afae1d6d901ed02f0b3c82ddcd6c781229ca636), [`664f989`](https://github.com/AshikNesin/groot/commit/664f989db27179fd61059a1002506c27c8264023), [`84f82a9`](https://github.com/AshikNesin/groot/commit/84f82a9ec4c54aab0b005c495f7bd14b4d46b9db), [`e3614e4`](https://github.com/AshikNesin/groot/commit/e3614e4bce049f0cb71ee28bcb24cfeed05fd110)]:
  - @groot/core@0.10.3
  - @groot/shell@0.11.0
  - @groot/ui@0.7.2

## 0.9.3

### Patch Changes

- [#123](https://github.com/AshikNesin/groot/pull/123) [`297f957`](https://github.com/AshikNesin/groot/commit/297f957bc0fcda60dcb63deb770bda7860e92b7e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Complete the typecheck graph: add a client typecheck script and CI step, and a coverage guard that fails when a source file belongs to no checked project. Repo-owned `.d.ts` files under the covered roots are typechecked in a dedicated skipLibCheck:false pass instead of counting toward coverage unchecked. The two live fixes touch kit source: the jobs client re-export path in `packages/jobs/src/client/types.ts`, the `cn` import in `packages/shell/src/components/PasskeyManager.tsx`, and the tooltip entry added to the `packages/ui/src/index.ts` barrel (tooltip.tsx existed since e997f40 but was never exported from the barrel before this PR), so the three kit packages carry the same patch as the root.

- [#127](https://github.com/AshikNesin/groot/pull/127) [`73677b0`](https://github.com/AshikNesin/groot/commit/73677b01da2163aca4d8c78c35f637b124a58b5e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Add a compiled consumer fixture for the shipped kit surface, an explicit exports map for @groot/ui and @groot/jobs, and a guard that fails when the map and the fixture drift.

- Updated dependencies [[`297f957`](https://github.com/AshikNesin/groot/commit/297f957bc0fcda60dcb63deb770bda7860e92b7e), [`73677b0`](https://github.com/AshikNesin/groot/commit/73677b01da2163aca4d8c78c35f637b124a58b5e), [`09fea32`](https://github.com/AshikNesin/groot/commit/09fea322f9fa0c12397d8dccbc88638612dd99ca)]:
  - @groot/shell@0.10.3
  - @groot/ui@0.7.1
  - @groot/core@0.10.2

## 0.9.2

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

- Updated dependencies [[`960a9c1`](https://github.com/AshikNesin/groot/commit/960a9c15e059e49b2edcfb837875c9efc399190d), [`e95a091`](https://github.com/AshikNesin/groot/commit/e95a09100a8459eab096df4d414ba081d8454112), [`81cfc6d`](https://github.com/AshikNesin/groot/commit/81cfc6d9797f3d51d6b79555ac933d1eebacb83a), [`bb4e94d`](https://github.com/AshikNesin/groot/commit/bb4e94d544ce23d4e8fe35411ff2fcc72bec4c3c), [`9477a61`](https://github.com/AshikNesin/groot/commit/9477a61b24c2f2d722ceb476cba652c34af96acb)]:
  - @groot/ui@0.7.0
  - @groot/shell@0.10.2
  - @groot/core@0.10.1

## 0.9.1

### Patch Changes

- [`9e5602a`](https://github.com/AshikNesin/groot/commit/9e5602a68d11df36357165df982f71cb8d6c2a79) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat: restore child-project primitives removed by the v2.6.0 dead-code audit

  The v2.6.0 simplification pass verified "zero importers" via the in-repo
  import graph — the right bar for app code, the wrong bar for a boilerplate's
  shipped surface. Child projects (nesins-finance being the reference fork)
  consumed these within months of forking, and their removal forces every
  consumer to vendor copies that then drift. Restored on proven child-project
  demand:

  - `@groot/ui`: `alert`, `select`, `pagination`, `tooltip` primitives and
    barrel exports (select alone had 30 importers in the first child project).
    The barrel now documents that this package is the component kit shipped to
    child projects — absence of in-repo importers is not dead code.
  - `@groot/core/logger`: `logPerformance` (duration-escalating performance
    record) and the breadcrumb subsystem (`addBreadcrumb` /
    `getBreadcrumbs` / `clearBreadcrumbs`, context wiring, `buildErrorContext`
    attachment) — used by child projects' job and ingestion instrumentation.
  - `@groot/core/storage`: `copyFile` (404-guarded object duplication for
    workflow/template-style derived files).

  `@groot/jobs` worker now emits a `logPerformance` record per completed/failed
  job (real in-repo consumer; slow jobs escalate to `warn` at >5s), and each
  restored surface ships with tests: breadcrumbs (context isolation, 50-cap),
  logPerformance (level escalation, record shape), copyFile (happy path, 404,
  independence), and Alert/Select/Pagination/Tooltip component tests.

  Not restored (no child-project demand, pure aliases): `createLogger` (use
  `logger.child`), `parseLimit`, the storage DTO type aliases, and the 16
  date helpers removed from `@groot/shell/lib/date.utils`.

- Updated dependencies [[`9e5602a`](https://github.com/AshikNesin/groot/commit/9e5602a68d11df36357165df982f71cb8d6c2a79)]:
  - @groot/core@0.10.0
  - @groot/ui@0.6.0
  - @groot/shell@0.10.1

## 0.9.0

### Minor Changes

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Codebase simplification pass — dead code, duplication, API surface

  Audit-driven cleanup, no behavior changes. Verified green across every layer: typecheck, lint, 211 unit tests, full build, 6 e2e tests. All removals were verified to have zero real consumers via import-graph resolution.

  Dead code (~1,300 LOC across 22 files):

  - date/shell lib helpers with zero callers (25→9 date fns; dropped `formatCurrency`, `debounce`, `truncate`, `getInitials`)
  - one-line Prisma pass-throughs in auth/passkey services; never-wired `auth.deleteUser`, `storage.copyFile`, 6 storage DTO aliases
  - vestigial breadcrumb subsystem (zero `addBreadcrumb` callers), dead `createLogger`/`logPerformance`/`parseLimit`/`useBulkUpload`/`todoJobOptions`
  - 4 orphan ui primitives: `alert`, `pagination`, `select`, `tooltip` (423 lines, zero real importers)

  Duplication:

  - The jobs client `Job`/`ScheduledJob` types now alias the server adapter's `QueueJob`/`ScheduledJobInfo` instead of maintaining a second drifting 19-field shape
  - `withJobToast` helper replaces 15 identical try/toast/catch blocks in `useJobs`/`useJobDetail`
  - `TextInputDialog` consolidates the CreateFolder/Rename dialogs

  Also fixes pre-existing breaks on main: the job-logger level gate was typed `pino.LevelWithSilent` (root tsc exited 2), the pretest hook resolved the DEV database when NODE_ENV wasn't set (now `NODE_ENV=test` everywhere; `ensure-test-db.ts` refuses to run when `TEST_DATABASE_URL` is unset), and login + todos e2e specs drifted from the UI copy.

### Patch Changes

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Simplify the jobs client: single source of truth for job types, withJobToast, shared job utils

  - The jobs client `Job`/`ScheduledJob` now alias the server adapter's `QueueJob`/`ScheduledJobInfo` (type-only import, erased in the client bundle) — one source of truth instead of two drifting 19-field shapes; the dead client `JobState` enum and two re-export shims are deleted.
  - `withJobToast` helper replaces 15 identical try/toast/catch blocks in `useJobs`/`useJobDetail`.
  - Job-level options helpers (`todoJobOptions`) and dead validation/constant exports removed.

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Start the honker scheduler loop and support multiple schedules per queue via options.key

  Two honker (SQLite) fixes:

  - The scheduler loop was never started, so cron schedules never fired. The adapter now starts honker on init.
  - `schedule()` used the job name as the honker schedule name, so scheduling the same job at two different times (e.g. 9:30am and 6pm daily) overwrote the first entry. `ScheduleJobOptions.key` is now honored by naming the schedule `job:key` (plain job name when no key, back-compat), mirroring pg-boss's singleton-key schedules. `getSchedules()` maps the composite name back to `{ name, key }`; `unschedule(name, key)` removes one entry.

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - DB-persisted job logs gated by ops log level — dashboard showed nothing in production

  The pino ROOT level (from config.logging.level, default `warn` in production) gated records before the JobLogStream ever saw them: info lines from job handlers were dropped, job_logs stayed empty, and the dashboard's log panel rendered nothing at all. Additionally pino.multistream's per-stream default level is `info`, so debug lines never persisted even in dev.

  - Pin the DB stream to an `info` floor: quieter ops levels (warn/error) only quiet the console, never the persisted history the dashboard reads.
  - Honor more-verbose ops levels (debug/trace) on the DB stream too.
  - Keep the console stream at the exact ops level; `silent` stays silent.
  - Engine-agnostic: JobLogStream writes via Prisma (job_logs), shared by honker (SQLite) and pg-boss (Postgres).

- Updated dependencies [[`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11), [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11)]:
  - @groot/core@0.9.0
  - @groot/shell@0.10.0
  - @groot/ui@0.5.0

## 0.8.3

### Patch Changes

- [#111](https://github.com/AshikNesin/groot/pull/111) [`19a086c`](https://github.com/AshikNesin/groot/commit/19a086c832c9a009ecef2ff3eaf905f24d54f2a7) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: prevent row navigation when selecting jobs in table

- [`d03042b`](https://github.com/AshikNesin/groot/commit/d03042b6798461138fccb5d1881b2f9e80521153) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat: render job-data links inline within the JSON view

  Replaces the separate Structured/JSON toggle in `JobJsonBlock` with a single
  read-only JSON panel that highlights resolver-matched values as clickable
  links. Link ranges are computed while pretty-printing (`stringifyWithLinks`)
  and rendered as CodeMirror decorations that navigate on click.

  - `JobJsonBlock` no longer toggles between `JobDataView` and raw JSON; it always
    shows JSON with inline link highlights.
  - `CodeMirrorEditor` gains `linkRanges` and `onLinkClick` props to drive
    `Decoration.mark` ranges + click handling, plus a `.cm-json-link` style.

- Updated dependencies [[`cc632b9`](https://github.com/AshikNesin/groot/commit/cc632b982912b5d9261bfd268813ed25a30ef395), [`d03042b`](https://github.com/AshikNesin/groot/commit/d03042b6798461138fccb5d1881b2f9e80521153)]:
  - @groot/core@0.8.1
  - @groot/shell@0.9.1

## 0.8.2

### Patch Changes

- [`399ee35`](https://github.com/AshikNesin/groot/commit/399ee35d36a4bae5fcd3df68b481170d6f68da53) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Adopt the shared UI primitives in the jobs client instead of local reimplementations.

  - `JobDetail` renders through `PageLayout`, using the new `breadcrumb` / `titleAdornment` slots and the `Breadcrumb` primitive. It previously duplicated `PageHeader`'s `<h1>` classes verbatim and hand-rolled its breadcrumb trail.
  - `JobsTable` and `ScheduledJobsPanel` use `Section` for their headings and import `tableColumnHeaderClass` instead of each declaring a local `COLUMN_HEADER` constant.
  - Empty and error surfaces in `JobsTable` and `JobDetail` use `EmptyState` / `ErrorState`, so their icon sizes and spacing now match every other list in the app.

- Updated dependencies [[`399ee35`](https://github.com/AshikNesin/groot/commit/399ee35d36a4bae5fcd3df68b481170d6f68da53), [`399ee35`](https://github.com/AshikNesin/groot/commit/399ee35d36a4bae5fcd3df68b481170d6f68da53)]:
  - @groot/shell@0.9.0
  - @groot/ui@0.4.0

## 0.8.1

### Patch Changes

- Updated dependencies [[`c097350`](https://github.com/AshikNesin/groot/commit/c0973502ae2e731094876e05dcfc9b3db6b3ccfc), [`c097350`](https://github.com/AshikNesin/groot/commit/c0973502ae2e731094876e05dcfc9b3db6b3ccfc), [`c097350`](https://github.com/AshikNesin/groot/commit/c0973502ae2e731094876e05dcfc9b3db6b3ccfc)]:
  - @groot/core@0.8.0
  - @groot/shell@0.8.0

## 0.8.0

### Minor Changes

- [`e64cc32`](https://github.com/AshikNesin/groot/commit/e64cc32d34a41936bba0b00f7758059eb2d83723) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add generic link resolution for job data fields.

  - **JobDataLinkContext**: New `JobsProvider` + `useJobDataLink` hook so consuming apps can configure a `linkResolver` that maps `(key, value)` to `{ to, label? }`.
  - **JobDataView**: Structured key-value renderer with recursive flattening (dot-notation keys). Linkable values render as `<Link>` with an ExternalLink icon.
  - **JobJsonBlock**: Added Structured/JSON toggle — defaults to structured view when a linkResolver is configured, raw JSON otherwise.

### Patch Changes

- [`02a221b`](https://github.com/AshikNesin/groot/commit/02a221b8f8a83ba095a12dc986090fce897af10f) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add job state label to the jobs table.

## 0.7.4

### Patch Changes

- Updated dependencies [[`0051546`](https://github.com/AshikNesin/groot/commit/005154619ee39ca399a96bcea02ba0fbbcfd3e91), [`5efcd19`](https://github.com/AshikNesin/groot/commit/5efcd19c4d87de3afc47c32d8aae8fe2bd20e525)]:
  - @groot/shell@0.7.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`90c30e0`](https://github.com/AshikNesin/groot/commit/90c30e02b09c3e355bd8a0aa0f431006dd55431b)]:
  - @groot/ui@0.3.0
  - @groot/shell@0.6.2

## 0.7.2

### Patch Changes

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

- Updated dependencies [[`011c6d5`](https://github.com/AshikNesin/groot/commit/011c6d5595ea9e4fff8911f56e497e497aecb380)]:
  - @groot/ui@0.2.2
  - @groot/shell@0.6.1

## 0.7.1

### Patch Changes

- Updated dependencies [[`b9906ec`](https://github.com/AshikNesin/groot/commit/b9906ec95ba2702d5f7f3176333e65be30a2ff8f)]:
  - @groot/shell@0.6.0

## 0.7.0

### Minor Changes

- [#84](https://github.com/AshikNesin/groot/pull/84) [`a9b3825`](https://github.com/AshikNesin/groot/commit/a9b3825a930988d6fcbe9e7f0e53cc8fce5b470e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Redesign jobs UI for consistency and add loading skeletons

  The jobs pages used a bespoke layout that diverged from the rest of the app:
  a small custom header, heavy `border-dashed` styling on stat cards / tables /
  detail blocks, and inconsistent button sizing. They now match the app's
  established design language:

  - Jobs and JobDetail use the shared `PageLayout` / `PageContainer` for a
    consistent header (title + description + actions) and spacing.
  - Stat cards are now a single compact clickable Card row (dub-inspired) instead
    of seven dashed-border boxes.
  - The jobs table and scheduled-jobs panel are wrapped in Cards with clean
    rounded borders; detail sections (Overview, Data, Output, Logs, Singleton,
    Error) use Card + CardHeader/CardTitle.
  - Actions, filter controls, and dialog triggers use the standard Button size
    scale and `size-*` icons.

  Loading states are now proper skeletons that match the loaded layout instead
  of a centered spinner or a sudden layout jump:

  - A reusable `skeletons.tsx` module (`JobsStatsSkeleton`, `JobsTableSkeleton` /
    `JobRowSkeleton`, `ScheduledJobsSkeleton`, `JobDetailSkeleton`) shares the
    shapes across every loading surface so they stay in sync with the real
    components.
  - Stats, the jobs table, scheduled jobs, and the job detail page all render
    their skeleton while their data loads.

## 0.6.2

### Patch Changes

- [`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Improve form field spacing and consistency

  The shared `form.tsx` primitives now apply more consistent spacing
  between fields. Updated the job dialogs (Add/Edit/Schedule) and
  AppSettings form to use the improved form components for uniform
  vertical rhythm across forms.

- [`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Truncate job IDs in the jobs list and toasts

  Job IDs are now shown truncated to 6 characters in the jobs list, and
  the same `formatJobId` helper is reused for job IDs in toasts so the
  short form is consistent everywhere a job is referenced.

- Updated dependencies [[`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1), [`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1), [`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1)]:
  - @groot/ui@0.2.1
  - @groot/shell@0.5.0
  - @groot/core@0.7.1

## 0.6.1

### Patch Changes

- [`986c902`](https://github.com/AshikNesin/groot/commit/986c9024f0f5a106a4a8822b96605c8ef9eee225) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(jobs): completed jobs and job types not visible on SQLite (honker)

  Two bugs in the honker (SQLite) adapter made the jobs dashboard lose parity
  with the Postgres (pg-boss) engine:

  1. **Completed jobs vanished.** `job.ack()` calls honker's `honker_ack()`,
     which DELETEs the row from `_honker_live`. pg-boss keeps completed jobs with
     `state='completed'` so the dashboard can list them. The adapter now marks
     the job `state='done'` in-place via SQL UPDATE (with a `worker_id` + claim
     guard to avoid races) instead of deleting it.

  2. **Completed/expired/cancelled state filters returned nothing.** The state
     filter queries had inline ternaries mapping `created`→`pending` and
     `active`→`processing`, but were missing `completed`→`done` (and
     `failed`→`dead`). Even if completed jobs existed, `WHERE state='completed'`
     matched nothing. Extracted a proper `toHonkerState()` reverse-mapping used
     by `getJobsByState`, `getJobs`, and `purgeJobsByState`.

  3. **"Add Job" dropdown was empty.** `getAvailableQueues()` only returns queues
     with rows currently in `_honker_live`. On a fresh database (or after
     purging), no job types appeared even though handlers were registered.
     `queries.getAvailableQueues()` now returns the union of adapter queues and
     registered handlers (`getRegisteredHandlers()`), which is the source of
     truth for triggerable job types.

## 0.6.0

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

### Patch Changes

- Updated dependencies [[`e0d78f5`](https://github.com/AshikNesin/groot/commit/e0d78f5d17c27df512cd53ec20277ffdc9cf19bb)]:
  - @groot/core@0.7.0

## 0.5.2

### Patch Changes

- [#73](https://github.com/AshikNesin/groot/pull/73) [`40eb1ec`](https://github.com/AshikNesin/groot/commit/40eb1ece15b0b3c299b32f12763f2c7be4ff25d0) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - perf: reduce memory and connection overhead in job queue

  - **PgBoss connection pool**: explicitly capped at `max=3` connections (`idleTimeoutMillis=30s`, `connectionTimeoutMillis=5s`). Previously used pg's default of `max=10`, creating up to 10 idle connections for background-job polling that needs at most 2-3.
  - **Job logger**: reuse a single module-level `pino-pretty` stream instance across all job executions instead of allocating a new `Transform` + `SonicBoom` writer on every job run.

- Updated dependencies [[`40eb1ec`](https://github.com/AshikNesin/groot/commit/40eb1ece15b0b3c299b32f12763f2c7be4ff25d0), [`1e85141`](https://github.com/AshikNesin/groot/commit/1e851410f1b5cdce9a6bcafd269da4f091c99245), [`225280b`](https://github.com/AshikNesin/groot/commit/225280b0899784e6fd92a363adb141dc7647bd24)]:
  - @groot/core@0.6.1
  - @groot/shell@0.4.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`86c1657`](https://github.com/AshikNesin/groot/commit/86c165721799f81f001ea8f3c986ffc984551b4e)]:
  - @groot/core@0.6.0

## 0.5.0

### Minor Changes

- [#69](https://github.com/AshikNesin/groot/pull/69) [`0c47508`](https://github.com/AshikNesin/groot/commit/0c47508c31623b46f051257048c19f7c86c89e2b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor(core): migrate backend validation from middleware to strictly-typed controller helpers

  Replaced the `validateBody`, `validateQuery`, and `validateParams` Express middlewares with inline controller helpers `parseBody`, `parseQuery`, and `parseParams`. This change improves type safety by directly leveraging `z.output<typeof Schema>` inside the controllers, eliminating the need for unsafe `as T` casting.

  - The `req.validated` property has been removed from the Express Request type.
  - All core and shared feature modules (auth, passkey, storage, jobs, settings) have been migrated.

### Patch Changes

- Updated dependencies [[`0c47508`](https://github.com/AshikNesin/groot/commit/0c47508c31623b46f051257048c19f7c86c89e2b)]:
  - @groot/core@0.5.0

## 0.4.1

### Patch Changes

- [`5f9eddd`](https://github.com/AshikNesin/groot/commit/5f9eddd7bba05222c378578a7d0900dac53d52a2) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: unify cross-package imports on @groot/\* aliases

  Standardizes import style so cross-directory imports always use the
  package alias (`@groot/core/*`, `@groot/shell/*`, `@groot/jobs/*`) while
  same-directory imports stay relative (`./`). Previously these were mixed —
  even within a single file (e.g. `../kv` next to `@groot/core/logger`) —
  making import style inconsistent across the codebase.

  ## @groot/core

  - Converted all cross-directory `../` imports to `@groot/core/*` aliases
    across `ai`, `auth`, `config`, `kv`, `middlewares`, `notification`,
    `passkey`, `settings`, `storage`, and `utils`.
  - Same-directory `./` imports left unchanged.
  - Prisma `../../generated/prisma/client` imports in `database/` kept
    relative (no alias maps to the generated output outside `src/`).

  ## @groot/shell

  - Converted cross-directory `../` imports to `@groot/shell/*` aliases
    across `components`, `hooks`, `lib`, `pages/storage`, `services`, and
    `store`.

  ## @groot/jobs

  - Converted cross-directory `../` imports to `@groot/jobs/client/*`
    aliases across the client `components/`.

- Updated dependencies [[`5f9eddd`](https://github.com/AshikNesin/groot/commit/5f9eddd7bba05222c378578a7d0900dac53d52a2)]:
  - @groot/core@0.4.1
  - @groot/shell@0.3.1

## 0.4.0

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

### Patch Changes

- Updated dependencies [[`83b3a6f`](https://github.com/AshikNesin/groot/commit/83b3a6f1ce34a28299b00f18645faabf3e9569a8)]:
  - @groot/core@0.4.0
  - @groot/ui@0.2.0
  - @groot/shell@0.3.0

## 0.3.0

### Minor Changes

- [#64](https://github.com/AshikNesin/groot/pull/64) [`ae54b49`](https://github.com/AshikNesin/groot/commit/ae54b4920f39b2dbd9432298855210cb4752cd57) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: reorganize codebase architecture

  - Flattened the `packages/` directory, merging `server`, `logger`, and `database` into `core`.
  - Renamed `client` to `shell`.
  - Moved boilerplate `auth`, `settings`, and `storage` modules out of `apps/web/src/client/pages` and into `@groot/shell`.
  - Replaced all legacy paths with their new equivalents in all codebase documentation, tests, and comments.

### Patch Changes

- Updated dependencies [[`ae54b49`](https://github.com/AshikNesin/groot/commit/ae54b4920f39b2dbd9432298855210cb4752cd57)]:
  - @groot/core@0.3.0
  - @groot/shell@0.2.0
  - @groot/ui@0.1.0

## 0.2.0

### Minor Changes

- [`07de4af`](https://github.com/AshikNesin/groot/commit/07de4afce92948ac8a657284548d21fb7a670910) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Extract logger into a dedicated `@groot/core/logger` package

  The Pino logger module moves out of `@groot/core/core/logger/` into its own
  flat `@groot/core/logger` package (mirrors `@groot/core/database` as a leaf). This removes
  the `@groot/jobs` → `@groot/core` reach-through for logger exports and gives
  foundational infrastructure its own package boundary.

  **Breaking — migration required for downstream repos:**

  - All `@groot/core/core/logger` imports must move to `@groot/core/logger`. Affected
    surfaces: server middlewares, kv store, shared services, the jobs backend,
    the app bootstrap, and tests that `vi.mock` the logger.
  - The logger no longer reads `env`/`config` eagerly. The server bootstrap must
    call `configureLogger({ level, service, nodeEnv })` once before request
    handling — `apps/web/src/server/index.ts` now does this as the first statement
    in `main()`:
    ```ts
    import { configureLogger } from "@groot/core/logger";
    configureLogger({
      level: config.logging.level,
      service: config.app.name,
      nodeEnv: env.NODE_ENV,
    });
    ```
    This preserves the `config.logging.level` / `config.app.name` YAML knobs.
  - `loggerConfig` / `logLevel` are now live bindings updated by `configureLogger`
    (read them at runtime, not import time). `isDevelopment` reads `process.env.NODE_ENV`
    directly (equivalent to the previous `env.NODE_ENV`).

  Notes:

  - `@groot/core/logger` is a leaf (deps: `pino`, `pino-pretty`, `dayjs`; `@types/express`/`@types/node` dev). No `@groot/*` deps.
  - `@groot/core`, `@groot/jobs`, and `apps/web` now declare `@groot/core/logger` as a workspace dependency.
  - `@groot/core` no longer contains the logger module; the `packages/core/src/logger/` directory is removed.
  - Configured via the esbuild/vitest/tsconfig `@groot/core/logger` alias.

### Patch Changes

- Updated dependencies [[`07de4af`](https://github.com/AshikNesin/groot/commit/07de4afce92948ac8a657284548d21fb7a670910)]:
  - @groot/core@0.2.0
  - @groot/core/logger@0.1.0

## 0.1.0

### Minor Changes

- [#60](https://github.com/AshikNesin/groot/pull/60) [`0473401`](https://github.com/AshikNesin/groot/commit/0473401aacc5ccd4e67e8def92e98b30ecd72a9a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Extract all jobs code into a dedicated `@groot/jobs` package

  The entire jobs vertical — pg-boss backend infrastructure, HTTP admin API,
  job logger, the dashboard UI, client types, and API methods — now lives in a
  single `@groot/jobs` package with two flat entry points:

  - `@groot/jobs/server/*` — pg-boss queue/worker/queries, routes, job logger
  - `@groot/jobs/client/*` — dashboard UI, `jobsApi`, types

  Business-specific handlers (`todo.jobs.ts`) and bootstrap wiring stay in
  `apps/web/`. This consolidates jobs code that was previously spread across
  `@groot/core` (`core/job`, `shared/jobs`, `core/logger`), `@groot/shell`
  (`types/jobs`, apiClient methods), and `apps/web` (dashboard UI).

  **Breaking — migration required for downstream repos:**

  - `createJobLogger` / `JobLogStream` / `createJobLogStream` moved from
    `@groot/core/core/logger` → `@groot/jobs/server/logger`. The
    `@groot/core/core/logger` re-exports are removed.
  - The 17 job methods were removed from `apiClient` (`@groot/shell/lib/api`).
    Use `jobsApi` from `@groot/jobs/client` instead.
  - `JobName` changed from an enum (with hardcoded `TODO_*` values) to
    `type JobName = string`. App-specific job names live with their handlers.
  - Server-side imports of job infra must move from
    `@groot/core/core/job/*` and `@groot/core/shared/jobs/*` to
    `@groot/jobs/server/*` (use explicit subpaths like `/worker`, `/logger`,
    `/routes` for the server bundle).
  - The jobs dashboard UI moved from `apps/web/src/client/pages/jobs/` to
    `@groot/jobs/client`. Import pages via `@groot/jobs/client`.

  The `database → logger → job-stream → database` module cycle is resolved as
  a side effect (job-stream left `@groot/core/core/logger`). `pg-boss` is no
  longer a dependency of `@groot/core` (it now lives in `@groot/jobs`).

### Patch Changes

- Updated dependencies [[`0473401`](https://github.com/AshikNesin/groot/commit/0473401aacc5ccd4e67e8def92e98b30ecd72a9a)]:
  - @groot/core@0.1.0
  - @groot/shell@0.1.0
