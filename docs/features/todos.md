# Todos feature

The todo domain is the reference feature module: one table, a Zod schema, a
service on Drizzle, a Hono router, three MCP tools, and two background jobs. To
build a new feature the same way, follow
[Adding a feature end to end](../guides/development.md#adding-a-feature-end-to-end).

## Files

| File                                                                    | Holds                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`db/schema.ts`](../../apps/web/src/server/db/schema.ts)                | The `todos` table and its row type                                      |
| [`todo.schema.ts`](../../apps/web/src/server/api/todo/todo.schema.ts)   | Zod schemas and the `Todo` wire type the client imports                 |
| [`todo.service.ts`](../../apps/web/src/server/api/todo/todo.service.ts) | Drizzle queries, `Boom` errors, and the one place that completes a todo |
| [`todo.routes.ts`](../../apps/web/src/server/api/todo/todo.routes.ts)   | The Hono router, mounted at `/api/v1/todos`                             |
| [`todo.mcp.ts`](../../apps/web/src/server/api/todo/todo.mcp.ts)         | The `list_todos`, `create_todo` and `set_todo_completed` tools          |
| [`todo.jobs.ts`](../../apps/web/src/server/api/todo/todo.jobs.ts)       | The `todo-cleanup` and `todo-summary` jobs                              |

[`app.ts`](../../apps/web/src/server/app.ts) mounts the router on the protected
sub-app, which runs `requireSession`, and passes both jobs to `registerJobs()`.
[`mcp/server.ts`](../../apps/web/src/server/mcp/server.ts) registers the tools.

## API

Mounted under `/api/v1/todos`, JWT required.

| Method   | Path   | Body                     | Returns                               |
| -------- | ------ | ------------------------ | ------------------------------------- |
| `GET`    | `/`    |                          | `200` todos, newest first             |
| `POST`   | `/`    | `{ title, completed? }`  | `201` the todo                        |
| `GET`    | `/:id` |                          | `200` the todo, `404` if none         |
| `PUT`    | `/:id` | `{ title?, completed? }` | `200` the updated todo, `404` if none |
| `DELETE` | `/:id` |                          | `204`, `404` if none                  |

Validation errors come back as
`{ success: false, error: { code: "VALIDATION_ERROR", message, details: { title: ["Title is required"] } } }`
with status `400`; an id that is not a positive integer (`abc`, `0`) is also
`400`. curl examples are in [API requests](../reference/api-requests.md#todos-jwt).

## Behaviour to keep

- **A write is its own existence check.** `update` and `deleteTodo` run one
  statement with `RETURNING`. No row back means the todo is missing, or was
  deleted while the request ran, and the answer is `404`.
- **`completed` and `completedAt` move together**, in the service only. Marking
  a todo done stamps `completedAt`. A todo already done keeps its stamp, so
  editing its title does not restart the cleanup clock. Reopening clears it.
- **Omitted means unchanged.** `updateTodoSchema` is written out, because
  `createTodoSchema.partial()` would keep the default of `completed` and reopen
  a done todo on a title-only update.
- **The wire type follows the table.** `tests/server/api/todos.test.ts` checks
  `Todo` against the row type, so a new column fails the typecheck until the
  wire type has it.

## Background jobs

| Job            | Data                             | Does                                                                                                                                |
| -------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `todo-cleanup` | `{ daysToKeep?: number }`        | Deletes todos completed (`completedAt`) more than `daysToKeep` days ago (0 to 36500, default 30); returns `{ deleted, daysToKeep }` |
| `todo-summary` | `{ includeCompleted?: boolean }` | Counts todos; returns `{ total, completed, pending }`. `includeCompleted` is only logged                                            |

Queue one with `todoCleanup.enqueue({ daysToKeep: 45 })` or
`POST /api/v1/jobs`; see [Background jobs](./jobs.md).

## Tests

- `tests/server/api/todos.test.ts`: the CRUD cycle, the update and delete race, and validation, through `app.request()`
- `tests/server/api/mcp.test.ts`: the todo tools through the SDK's client
- `tests/server/app/todo.jobs.test.ts`: the jobs through `enqueue()`, the jobs API and `runTick()`, as the app registers them

## Client

- `apps/web/src/client/pages/todo/` — the `Todos` page and `hooks/useTodos.ts`:
  `useTodos()` (the `TODOS_KEY` query) and `todosApi` (`create`, `update`,
  `remove`), typed with the wire types imported type-only from
  `todo.schema.ts`, never copied.
- The page runs each call through `useAction` (`@groot/shell/lib/feedback`):
  it toasts the outcome, words a failure with `describeError` (the server's
  message, an offline sentence, or the action's fallback), ignores a second
  click while one runs, and invalidates `TODOS_KEY`.
- The page is one entry in the `PAGES` list in `apps/web/src/client/App.tsx`,
  which gives it the `/todos` route and its navigation entries.
- Requests go through `apiClient` from `@groot/shell/lib/api`, which unwraps the
  `{ success, data }` envelope.
