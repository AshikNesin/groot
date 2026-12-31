# groot agent index

Use **pnpm**, never npm, yarn or a bare `vp`. Run `pnpm install` in each new
worktree, or its git hooks never run. Pre-commit runs gitleaks and staged lint,
and pre-push runs `pnpm typecheck`. `pnpm verify` runs every check the Tests
workflow runs, on your working tree with its uncommitted and untracked files.
Guides start at [`docs/README.md`](./docs/README.md).

## Rules and their enforcers

Each R id is a lint rule in `scripts/lint/boundaries.ts`, run by `pnpm check`.

| Rule                                                                                            | Enforcer                                                       |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Packages never import from `apps/`.                                                             | R1                                                             |
| Server code and `packages/` use Web APIs, never `node:` modules; they also run on Workers.      | R2                                                             |
| Read env through core `env`, never `process.env`.                                               | R3                                                             |
| Import `cn` from `@groot/ui/lib/utils`.                                                         | R4                                                             |
| Render breadcrumbs with `Breadcrumbs` from `@groot/ui/breadcrumb`.                              | R5a, R5b, R5c                                                  |
| UI primitives (Base UI, Radix, cmdk) are imported only in `packages/ui`; pages use `@groot/ui`. | R10                                                            |
| A `*.schema`, `wire-types` or contract module imports only `zod` and others like it.            | R14                                                            |
| Mount every route through a `defineFeature()` in the app's `features`, never on the app.        | R18                                                            |
| Every feature and MCP tool set that the app loads is in that list.                              | `createApp()` fails the boot                                   |
| Each route of a public feature has a guard before it, or is named in the feature's `open`.      | `createApp()` fails the boot                                   |
| A `*.internal.ts` module is private: import it by relative path, inside its own package only.   | R19, and `scripts/check-kit-exports.ts`                        |
| An API slice's server and client share one `defineContract()`, never raw `apiClient`.           | R17, and `pnpm typecheck`                                      |
| Code, `scripts/`, `.groot/` and every test under `tests/` typecheck.                            | `pnpm typecheck`, run by the pre-push hook                     |
| No unused file or export.                                                                       | `pnpm check:dead`                                              |
| Every path, link and `pnpm` script a doc names exists.                                          | `pnpm check:doc-refs`                                          |
| Every GitHub Action is pinned to a commit SHA, never a tag.                                     | `pnpm check:action-pinning`                                    |
| UI colors come from design tokens.                                                              | `pnpm check:tokens`                                            |
| A new check is one line in `scripts/gates.mjs`, never a step in `test.yml`.                     | `pnpm check:coverage`                                          |
| The server bundle starts with only production dependencies installed.                           | `pnpm check:boot`, after `pnpm build`                          |
| Add a server path to both `isServerRoute` and `run_worker_first` in `wrangler.jsonc`.           | `scripts/check-server-routes.ts`                               |
| Every key of `envSchema` is in `.env.example`.                                                  | `scripts/check-env-example.ts`                                 |
| Change a `schema.ts`, then commit `pnpm db:generate`'s SQL.                                     | Migrations gate in `scripts/gates.mjs`                         |
| Never edit an applied migration.                                                                | `pnpm check:migrations-immutable`                              |
| A managed-path change adds a changeset or `.no-release/` reason.                                | `pnpm check:changesets`                                        |
| Remove or rename a kit export only in a major, after a deprecation.                             | `scripts/check-kit-exports.ts`                                 |
| No transactions in `packages/` or server code; D1 has none.                                     | R7                                                             |
| Never read a row or key, then write it: make one guarded write, or kv `take`, `add`, `update`.  | R15                                                            |
| Only `bootstrap()` sets `db`; never open a driver.                                              | R8a, R8b                                                       |
| Test dates derive from `FIXED_NOW` in `tests/test-clock.ts`.                                    | `tests/server/setup.ts` freezes `Date`                         |
| A server test file leaves no env, global, server, socket, child process or due timer behind.    | `tests/server/fixtures/file-isolation.ts`, run after each file |
| Only the session guard sets the `SESSION_INVALID` code.                                         | R9                                                             |
| Use `dayjs` for date/time manipulation, arithmetic, and part extraction.                        | R11                                                            |
| Never import `useMutation` or `MutationObserver` from React Query; use `useAction` instead.     | R12                                                            |
| Load page data with `usePageQuery` and show it with `<QueryView>`, never raw `useQuery`.        | R16                                                            |
| Define a job with `defineJob`, list it in its feature's `jobs`, queue it with its `enqueue()`.  | R13, and `registerJobs()` fails the boot                       |
| Await or return every promise, Drizzle ones too; `void` only one that reports its own failure.  | `pnpm check`, set in `vite.config.ts`                          |
| A new test fails on the old code and checks an observable result.                               | Testing, below                                                 |
| Once authorized, merge when `pnpm verify` passes with nothing SKIPPED. Do not wait for CI.      | `pnpm verify`, `pnpm check:coverage`                           |
| Synced files work in a child project: its own app and `AGENTS.md`, no todo demo.                | `scripts/check-child-project.ts`                               |
| Turn each operator correction into a row here.                                                  | Judgment, see below                                            |

Wire types are R1's one exception: `import type` from `@groot/core` or
`@groot/jobs` into `@groot/shell` is erased at build. Publish each slice's wire
types once in a web-neutral leaf module (a `*.schema.ts` or `wire-types.ts`),
with dates as ISO strings, and import them instead of copying a response type.
The slice's [contract](./docs/features/todos.md#the-contract) goes in the same
module, and the client imports that one as a value.

D1 has no transactions, so `db.transaction()` does not compile. Use single
statements, `RETURNING`, compare-and-set updates or idempotent retries. An app
that runs only on Node, with its Workers entry deleted, calls `nodeDb()` from
`@groot/core/database/node` for a sync `transaction()` with no `await` inside.

When the operator corrects an agent, fix the mistake and add its row. If the
row was already here with no enforcer, fix it higher (structure, type, lint,
test) in the same change.

## Testing

Server and client tests use Vitest. End-to-end tests use Playwright. Commands,
layout, and helpers are in [Testing](./docs/guides/testing.md). Run `pnpm test`
for the server, `pnpm test:client` for the client, and `pnpm test:all` for
both.

After a change, prefer `pnpm test --since-last-run` and
`pnpm test:client --since-last-run` to run only tests whose loaded
files changed since their last run (no Git needed; the first such run
is a full suite that records those files). Use `pnpm test --changed`
for uncommitted work, or `pnpm test --changed origin/main` for
everything on the branch since main (same flags on `pnpm test:client`).
Never put `--` before a flag or a file name: the runner ignores what
follows it and runs the whole suite.
Before you finish, run `pnpm verify` once. It runs what CI runs.

Add a test only when the change needs one.

- Write the test first. It fails on the code before the change and passes
  after the change.
- Do not add a test that already passes on the old code.
- Do not mock the function the change edits and then assert that the mock was
  called. That test passes whether or not the fix works. Call the real
  function and assert a result a caller can observe: a return value, a
  database row, the status and body from `app.request()`, or text on the
  screen.
- A callback the unit accepts, or a `fetch` stub, records a boundary the unit
  does not own. Assert the value that crossed it (the arguments, or the
  request URL, method, and body) or the text a person sees. A bare call to
  `toHaveBeenCalled()` is not that assertion.
- Do not add a snapshot or a large fixture for a one-line fix.
- A change with no unit-test seam needs the steps and the result in the pull
  request. A screen only Playwright drives, and a Workers-only runtime, are
  examples. Do not add a test file that cannot run the code.

Server tests call the real app in-process and the in-memory SQLite database
from `tests/server/setup.ts`. Leave `db` and the module under test real. Mock
an external service only, such as a vendor HTTP API or the browser WebAuthn
API. In a client test, stub `fetch` with `vi.stubGlobal` and leave `apiClient`
and feature API wrappers real, so the envelope and the error text stay the
ones the app ships. Take dates from `FIXED_NOW` in `tests/test-clock.ts`.

## Everyday commands

`pnpm dev` · `pnpm verify` · `pnpm test` · `pnpm check` · `pnpm build` ·
`pnpm db:generate` · `pnpm db:migrate` · `pnpm check:worker` (Workers bundle
dry run) · `pnpm groot:sync` (apply boilerplate updates) · `pnpm groot:check`
(dry run)

## Where to look

[Architecture](./docs/guides/architecture.md) ·
[Development](./docs/guides/development.md) ·
[Migrations](./docs/guides/database-migrations.md) ·
[Testing](./docs/guides/testing.md) ·
[Deploy (Node)](./docs/guides/deploy.md) ·
[Deploy (Workers)](./docs/guides/deploy-cloudflare.md) ·
[Config](./docs/reference/config.md) ·
[State machines](./docs/reference/state-machines.md), read before changing a state ·
[Todos, the reference feature](./docs/features/todos.md) ·
[Jobs](./docs/features/jobs.md) · [MCP](./docs/features/mcp.md) ·
[Design system](./docs/features/dls.md) ·
[Decisions](./docs/adr/README.md), read before reversing one ·
[groot sync](./docs/guides/sync.md) ·
[Setup](./docs/setup-guide.md), [`.env.example`](./.env.example),
[`packages/core/src/env.ts`](./packages/core/src/env.ts)

## Scope

If you find a bug unrelated to the changes you're making, mention it briefly and open a new issue to track it. Don't stop to fix it.
