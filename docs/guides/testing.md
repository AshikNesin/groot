# Testing

Vitest (through Vite+) for server and client tests, Playwright for end to end.
Server tests never start an HTTP server: the Hono app is called in-process with
`app.request()` against an in-memory SQLite database.

## Commands

```bash
pnpm test           # server tests, single run
pnpm test:watch     # server tests, watch mode
pnpm test:client    # client tests (jsdom)
pnpm test:all       # both
pnpm test:e2e       # Playwright (starts the dev server itself)
```

`pnpm test` and `pnpm test:client` take Vitest's flags and file names:

```bash
pnpm test tests/server/until.test.ts   # one file
pnpm test --since-last-run             # files whose imports changed since they last ran
pnpm test --changed                    # files that import uncommitted changes
pnpm test --changed origin/main        # files that import changes on the branch
```

Do not put `--` before them. The runner ignores everything after it, so
`pnpm test -- --changed` runs the whole suite.

The last three follow imports. A change to a module the app loads at boot, such
as most of `packages/core/src`, selects every server test, because
`tests/server/setup.ts` boots the app. A change to a script that a test starts
as a child process selects nothing, so name the test file.

## Server test setup

`tests/server/setup.ts` runs before every test file and boots the app through
the same `startWebApp()` as the entries, with:

- `NODE_ENV=test`, `DATABASE_URL=":memory:"`, `LOG_LEVEL=silent`
- a fresh in-memory database per file: a copy of one database per worker that
  `openDatabase(":memory:")` migrated once (`tests/server/fixtures/test-db.ts`)
- `memoryStorage()` for uploads
- `jobs.enabled = false` (a `NODE_ENV=test` default), so nothing runs in the
  background; tests call `runTick()` when they want jobs processed

Within a file, clear what you need in `beforeEach` (e.g. `await db.delete(todos)`,
`jobRunner.reset()`).

The setup calls two names in the project's own code: `startWebApp(runtime)` in
`apps/web/src/server/app.ts` and `openDatabase(url)` in
`apps/web/src/server/db/node.ts`.

## Isolation between files

The `server` project runs with `isolate: false`: each worker loads the app's
modules once and runs file after file in them, instead of reloading the app for
every file. What one file leaves in module or process state is there for the
next file in its worker, so after every file
`tests/server/fixtures/file-isolation.ts`:

1. Undoes Vitest's own changes: `vi.useRealTimers()`, `vi.unstubAllEnvs()`,
   `vi.unstubAllGlobals()`, `vi.restoreAllMocks()`.
2. Stops and resets shared server state: stops `jobRunner`, flushes in-flight
   job logs, calls `jobRunner.reset()`, clears the error reporter and log
   scrubber, and restores the logger writer.
3. Closes the file's database (`closeTestDatabase()`). The next file gets a
   fresh in-memory copy from the worker's migrated template.
4. Fails the file if it left behind anything the reset cannot undo:
   - `process.env` changed without `vi.stubEnv`
   - a global added without `vi.stubGlobal`
   - a server, socket, child process, pipe, watcher, signal listener or TTY it
     opened and did not close
   - a ref'd timer (`setTimeout`/`setInterval`) it set that is still due

The rules that follow:

- Set env vars with `vi.stubEnv` and globals with `vi.stubGlobal`, never by
  assignment.
- Close every server, socket and child process the file opens, in the test or
  in `afterAll`, and await the close.
- Clear a timer you race against (`Promise.race([work, timeout])`): put the
  `clearTimeout` in a `finally`. An unref'd timer does not count, so
  `AbortSignal.timeout()` after a finished fetch is fine.
- A file that calls `vi.mock`, `vi.doMock`, `vi.unmock`, `vi.doUnmock`, or
  `vi.resetModules` — or mutates/audits module-load registries
  (`listedFeatures()`, `jobRunner.unregistered()`, `defineFeature()`) — runs in
  the `server:isolated` project, which loads modules per file.
  `vitest.config.server.ts` discovers module-mock and registry-audit files
  through `tests/server/fixtures/isolated-suites.ts`, so a new one lands in the
  right project automatically.

`tests/server/checks/file-isolation.test.ts` runs a probe file for each kind of
leak through the real setup and checks that each one fails.

## Where a server test goes

The folder says what the test drives, and `TEST_AREA_OWNERSHIP` in
`.groot/lib/patterns.ts` says which source each folder owns for sync.

| Folder                 | Holds                                                                     |
| ---------------------- | ------------------------------------------------------------------------- |
| `tests/server/core`    | A `@groot/core` module called directly: kv, logger, config, session token |
| `tests/server/api`     | A kit route through the kit's app: auth, passkey, MCP, storage, settings  |
| `tests/server/jobs`    | `@groot/jobs` server code                                                 |
| `tests/server/ai`      | `@groot/ai`                                                               |
| `tests/server/groot`   | The sync tool in `.groot/`                                                |
| `tests/server/checks`  | A gate or lint rule in `scripts/`                                         |
| `tests/server/scripts` | A build check in `scripts/`: the dependency closure, the pruned boot      |
| `tests/server/app`     | This project's own app; not synced                                        |

So `core/session.test.ts` signs and verifies a token, and
`api/session.test.ts` signs in over HTTP and reads the cookie.

## Helpers

A test under `tests/server/app` checks this project's app and imports from
`tests/server/helpers.ts`. A test in any other folder syncs to child projects,
where groot's demo is gone, so it uses the kit's own app instead:
`createTestApp()` from `tests/server/api/kit-app.ts` and the rest from
`tests/server/api/client.ts`.

| Helper                                             | Does                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createTestApp(options?)`                          | From `helpers.ts`, this project's `createWebApp()`. From `kit-app.ts`, an app of every kit feature on the default config. Each has rate-limit counters of its own. Pass `clientAddress` (a resolver such as `(c) => c.req.header("x-test-peer")`) to say who each request is from instead of faking a socket |
| `api(app, path, { method, json, token, headers })` | Sends the request, returns `{ status, headers, body }`; `body` is the envelope, a 204 yields `{ success: true }`                                                                                                                                                                                             |
| `signIn(app)`                                      | Creates a unique user and logs in; returns `{ token, user, email, password, cookie }`                                                                                                                                                                                                                        |
| `adminHeaders()`                                   | `{ "x-admin-auth-key": env.ADMIN_AUTH_KEY }`                                                                                                                                                                                                                                                                 |

A synced test that needs another config calls core's `setConfig(overrides)`,
and `setConfig()` to restore the defaults.

## Layout

```
tests/
├── server/
│   ├── setup.ts · helpers.ts
│   ├── core/      # @groot/core units: env, config, logger, kv, storage adapters, D1 migrator, …
│   ├── jobs/      # @groot/jobs/server: queue + tick, schedules, housekeeping, routes, job logger
│   ├── api/       # HTTP tests through the kit's routers: auth, MCP, passkey, settings, storage
│   ├── app/       # app-owned: the web app, todos, todo jobs (project-local, not synced)
│   ├── checks/    # repo guards: the lint rules, and suites for checks in `scripts/`
│   ├── groot/     # sync tooling
│   ├── ai/        # @groot/ai
│   └── scripts/   # build scripts (runtime closure)
├── client/        # jsdom + testing-library (configured in vite.config.ts): the kit's pages and components
├── client-app/    # app-owned: the same for the app's own pages (project-local, not synced)
├── e2e/           # Playwright specs + global-setup.ts
└── kit-consumers/ # a child's code, compiled with every kit file by pnpm typecheck:kit (never executed)
```

`.groot/lib/patterns.ts` decides which tests sync. The folders in its
`TEST_AREA_OWNERSHIP` sync with the source they exercise, and `SYNC_PATTERNS`
adds the shared setup files. `tests/server/app`, `tests/client-app` and the
specs in `tests/e2e` stay project-local. The "Child project" gate runs every
synced test in a generated child project (`scripts/check-child-project.ts`).

`pnpm typecheck` compiles every test with the code it tests: `tsconfig.json`
includes `tests/server`, `scripts` and `.groot`, `apps/web/tsconfig.json` includes `tests/client` and
`tests/client-app`, and `tests/e2e/tsconfig.json` covers the Playwright specs. A
wrong import or a missing argument in a test fails there, before the suite runs.

## Patterns

Copy the test nearest to yours:

| To test                        | Copy                                                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| An API route                   | [`tests/server/app/todos.test.ts`](../../tests/server/app/todos.test.ts): `createTestApp()`, `signIn(app)`, then `api(app, path, …)`     |
| An admin-key route             | [`tests/server/api/auth.test.ts`](../../tests/server/api/auth.test.ts): the same, with `headers: adminHeaders()`                         |
| A job handler                  | [`tests/server/app/todo.jobs.test.ts`](../../tests/server/app/todo.jobs.test.ts): `enqueue()`, `await runTick()`, then assert on the row |
| A `@groot/ui` component        | [`tests/client/components/ui/Button.test.tsx`](../../tests/client/components/ui/Button.test.tsx)                                         |
| A component that calls the API | [`tests/client/components/shell/AppSettings.test.tsx`](../../tests/client/components/shell/AppSettings.test.tsx), described below        |

### Services and units

Call them directly; the database is real, so there is nothing to mock
(`tests/server/core/kv.test.ts`, `tests/server/jobs/queue.test.ts`). Reach for
`vi.mock` only for external services.

### A client component

Render it the way `main.tsx` mounts the app: a client from
`createShellQueryClient({ queries: { retry: false } })` in a
`ShellQueryProvider`, and `GrootUIProvider` for confirmations and toasts. Stub
`fetch` with `vi.stubGlobal` rather than mocking `apiClient`, so the envelope,
`ApiError` and the error wording are the real ones, and assert on the toast
text a person reads (`tests/client/components/shell/AppSettings.test.tsx`,
`tests/client/lib/query-client.test.tsx`).

### Dates and time

Both setup files call `pinClockWhileLoadingAndBeforeEachTest()` from
`tests/test-clock.ts`. It runs `vi.setSystemTime(FIXED_NOW)` when the setup
loads and again before every test, so `Date` reports `FIXED_NOW` on any real
day and does not tick. That covers a test file's module scope too,
such as a token minted at the top of the file. Only `Date` is faked:
`setTimeout`, `setInterval` and `performance.now()` stay real.

- A fixture that must lie in the future uses `futureIso(days)`, never a date
  literal. A literal passes on the day it is written and fails once the real
  clock passes it. Against the frozen clock it gives the same result on any
  day.
- A test that needs another instant calls `vi.setSystemTime(...)` in its body.
  The next test starts at `FIXED_NOW` again.
- A test that needs time to pass (a TTL that lapses, a measured wait, two calls
  that need distinct milliseconds) moves the frozen clock forward with
  `vi.setSystemTime(Date.now() + ms)` instead of sleeping, as in
  `tests/server/core/kv.test.ts`.
- Code that reads `Date.now()` between timers, such as a deadline loop, runs
  under `vi.useFakeTimers()` with `await vi.advanceTimersByTimeAsync(ms)`. The
  default fakes `Date` too, starting at `FIXED_NOW`, so both move together.
  Reset with
  `vi.useRealTimers()` in `afterEach`.
- `vi.useFakeTimers({ toFake: [...] })` without `"Date"` in the list puts the
  real `Date` back until `vi.useRealTimers()`, and `vi.setSystemTime(...)`
  then moves only the fake timers' clock, not `Date`. List
  `"Date"` when the test writes or compares dates. The setup's `beforeEach`
  calls `vi.useRealTimers()` before it pins `FIXED_NOW`, so the next test
  starts frozen even if this one never restored its timers.
- Wait for asynchronous work with `until(check, what, ms)` or
  `eventually(check, ms)` from `tests/server/fixtures/until.ts`, never a
  `Date.now()` deadline loop, which never ends on the frozen clock. Their
  deadlines read real time and stop just before the test's own timeout, so a
  stuck wait fails with `Timed out waiting for <what>` rather than vitest's
  generic timeout.
- Do not call `vi.useRealTimers()` to opt a test out of the frozen clock. A row
  written at the real time is later read against `FIXED_NOW`, and the result
  depends on the day the suite runs. Call it only to undo `vi.useFakeTimers()`.

## Coverage checklist per route

1. Success path with the right status (`200`, `201`, `204`) and body shape
2. Validation errors (`400` with `error.details`)
3. Auth guard (`401` without a token; `401`/`403` on admin routes)
4. Edge cases: missing resources (`404`), bad ids, pagination limits

## Client tests

Vitest and `@testing-library/react` in jsdom. `vite.config.ts` holds the test
config, so the import aliases are the build's own.

## End to end

`pnpm test:e2e` runs `tests/e2e/*.spec.ts` in Chromium, headed locally and
headless when `CI` is set (`playwright test -c playwright.headless.config.ts`
forces headless with a list reporter). Playwright starts the server itself on
`http://localhost:3000` against a throwaway database: it deletes
`data/e2e.db*`, seeds its todos with `scripts/seed.ts` and runs
`tsx watch apps/web/src/server/entry.node.ts` with
`DATABASE_URL=file:./data/e2e.db`; `tests/e2e/global-setup.ts` then creates a
fresh admin through `/api/v1/auth/setup` with a random password written to
`tmp/e2e-user.json`. No credential is committed. Your `data/dev.db` is never
touched.

Playwright always starts its own server, so stop `pnpm dev` first if it holds
port 3000. CI does not run Playwright.

## Continuous integration

`.github/workflows/test.yml` prepares the runner and runs `pnpm verify`. Run
`pnpm verify` before you push, and you run the same checks. The list lives in
`scripts/gates.mjs`, and the first failure stops the run and prints the command
that reruns that check alone.

| Order | Checks                                                                                                                    | Alone                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1     | Static gates: a gitleaks scan (`scripts/secret-scan.sh`), typechecks, lint, the repo checks and a generated child project | `pnpm verify:static`                                                            |
| 2     | Server and client tests                                                                                                   | `pnpm test:all`                                                                 |
| 3     | The production build, its runtime dependencies, a wrangler dry run and the pruned production boot                         | `pnpm build`, then `pnpm check:closure`, `pnpm check:worker`, `pnpm check:boot` |

The checks read the working tree, so they judge staged, unstaged and untracked
files as if you had committed them. A gate that needs a commit gets one from
`workingTreeCommit()` in `scripts/lib/working-tree.mjs`, which leaves your
branch and index alone.

The build replaces `dist`, so stop a `pnpm start` that serves from it first.

The pruned production boot copies that commit and `dist` to a temporary
directory, runs `pnpm install --prod`, and starts `node dist/server/bundle.js`
on a free port. It passes when `/health` answers, `/` serves the client, and
the server exits within 15 s of `SIGTERM`. The server gets only the variables
that production requires. If your app requires more, list them in your own
`package.json`, which a groot sync keeps:

```json
"check:boot": "node scripts/check-pruned-boot.mjs BILLING_URL=https://billing.test"
```

The secret scan comes first because it checks the commits a push adds and the
whole working tree, so a credential that predates the range is caught too. It
downloads gitleaks once per worktree. When the download fails outside CI, the
scan is skipped, and the last line of the run says so. In CI (`CI=true` or
`GITHUB_ACTIONS=true`) a failed download fails the run.

`pnpm verify` runs the tests with `CI=true`, so a stray `it.only` fails here
too. Three differences remain:

- CI runs Node 24, whatever version you have installed.
- On a pull request, CI tests your branch merged into the base.
- CI has no ignored files, so an import of one resolves only on your machine.
