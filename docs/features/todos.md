# Todos feature

The todo domain is the reference feature module: one table, an API contract, a
service on Drizzle, three MCP tools, two background jobs, and the feature that
declares them. To build a new feature the same way, follow
[Adding a feature end to end](../guides/development.md#adding-a-feature-end-to-end).

## Files

| File                                                                    | Holds                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`db/schema.ts`](../../apps/web/src/server/db/schema.ts)                | The `todos` table and its row type                                      |
| [`todo.schema.ts`](../../apps/web/src/server/api/todo/todo.schema.ts)   | `todosContract`, its request schemas and the `Todo` wire type           |
| [`todo.service.ts`](../../apps/web/src/server/api/todo/todo.service.ts) | Drizzle queries, `Boom` errors, and the one place that completes a todo |
| [`todo.mcp.ts`](../../apps/web/src/server/api/todo/todo.mcp.ts)         | The `list_todos`, `create_todo` and `set_todo_completed` tools          |
| [`todo.jobs.ts`](../../apps/web/src/server/api/todo/todo.jobs.ts)       | The `todo-cleanup` and `todo-summary` jobs                              |
| [`todo.feature.ts`](../../apps/web/src/server/api/todo/todo.feature.ts) | `todosFeature`: who may call it, one handler per endpoint, jobs, tools  |

[`app.ts`](../../apps/web/src/server/app.ts) lists `todosFeature` and says
nothing else about todos. Its `access: "session"` mounts the routes behind
`requireSession`.

## The contract

`todosContract` in `todo.schema.ts` declares each endpoint once: its route, its
request schema and what it returns. `todo.feature.ts` answers it with
`contractRoutes(todosContract, handlers)`, and `useTodos.ts` calls it with
`contractClient(todosContract)`. Neither side repeats a path. A handler that
does not return a declared field, a call that sends a wrong body and a client
that reads a field the response lacks all fail `pnpm typecheck`.

- **A handler takes the parsed body and returns the data.** `contractRoutes`
  adds the envelope and the status. A handler may return a `Date` where the wire
  type has a string.
- **Only declared fields are sent.** `contractRoutes` parses each answer with
  the endpoint's response schema. TypeScript lets a handler return more than the
  schema names, such as a whole row, and `z.object()` drops the rest.
  `z.looseObject()` and `z.custom<T>()` drop nothing.
- **An answer that does not match its schema is a `500`.** In a list, one bad
  row fails the whole list, so a response schema describes what the table can
  hold, not what a form accepts: `z.string()`, not `z.string().min(1)`, and
  `z.string().nullable()` for a date, because JSON has `null` for one that cannot
  be read. Where
  other code can write a row in any shape, such as JSON in the `kv` table, the
  service skips a bad row and logs its key, as `getAll()` in
  [`app-settings.service.ts`](../../packages/core/src/settings/app-settings.service.ts)
  does.
- **In an answer, use `z.string()` and `z.number()`, not `z.coerce.*`.** A
  coerced response field turns a handler's `null` into `"null"` or `0`.
- **Return a choice of shapes with `z.discriminatedUnion()`.** A plain `z.union`
  takes the first shape that fits, and drops the fields only a later one names.
- **Throw a `Boom` for an error.** A handler cannot return its own error
  response, except where the endpoint `returns: bytes`.
- **Route params are strings.** Read an id with `parseId(params.id)`.
- **The client bundles this module**, so it imports only `zod`,
  `@groot/core/contract` and other `*.schema` modules. Lint rule R14 checks
  every `*.schema` module, so none brings in server code for another.

[`contract.ts`](../../packages/core/src/contract.ts) documents every option.
Todos needs only JSON; `tests/server/core/contract.test.ts` has a working
example of each of these:

| Endpoint                  | Declare                                  | Handler                                | Client                           |
| ------------------------- | ---------------------------------------- | -------------------------------------- | -------------------------------- |
| Query string              | `query: schema`                          | `({ query }) => …`                     | `api.list({ query })`            |
| Upload (multipart)        | `form: schema` with `z.instanceof(File)` | `({ form }) => …`                      | `api.upload({ form: { file } })` |
| File or streamed download | `returns: bytes`                         | returns its own `Response`             | a `Blob`, or `api.zip.url()`     |
| Its own middleware        | nothing                                  | `upload: [routeBodyLimit(n), handler]` | nothing                          |

The headers and content of a `bytes` response are outside the contract. Its
path and query are inside it.

`defineContract` refuses a schema that would compile and then fail on real
requests, and the type error names the schema to use. Write the base and the
endpoints in the call, or with `satisfies Endpoints`: a type annotation hides
them from these checks, so it is refused too.

| Part        | Travels as     | Use                                                                    | Not                                                         |
| ----------- | -------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| Query, form | Text           | `z.coerce.number<number \| string>()`, `z.stringbool()`, `.optional()` | `z.number()`, `z.boolean()`, `z.coerce.*`, `.nullable()`    |
| Form files  | One, or a list | `z.preprocess((v: File \| File[]) => [v].flat(), …)`                   | `z.array(z.file())`                                         |
| JSON body   | JSON           | `z.iso.datetime()`, `z.json()`                                         | `z.date()`, `z.unknown()`, `z.any()`                        |
| JSON answer | JSON           | `z.string()` for a date, `z.unknown()` in a field                      | `z.date()`, `z.coerce.date()`, `z.any()`, a nullable answer |

Take a boolean query or form field with `z.stringbool()`. `z.coerce.boolean()`
reads `"false"` as true, and the check cannot see it in
`z.coerce.boolean<string>()` or `z.string().pipe(z.coerce.boolean())`.

## API

Mounted under `/api/v1/todos`, for signed-in callers.

| Method   | Path   | Body                     | Returns                                                         |
| -------- | ------ | ------------------------ | --------------------------------------------------------------- |
| `GET`    | `/`    |                          | `200` todos, newest first                                       |
| `POST`   | `/`    | `{ title, completed? }`  | `201` the todo                                                  |
| `GET`    | `/:id` |                          | `200` the todo, `404` if none                                   |
| `PUT`    | `/:id` | `{ title?, completed? }` | `200` the updated todo, `404` if none, `400` with neither field |
| `DELETE` | `/:id` |                          | `204`, `404` if none                                            |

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
- **The wire type follows the table.** `Todo` is inferred from `todoSchema`,
  which is also the MCP tools' output schema. `tests/server/app/todos.test.ts`
  checks it against the row type, so a new column fails the typecheck until the
  wire type has it.

## Background jobs

| Job            | Data                             | Does                                                                                                                                |
| -------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `todo-cleanup` | `{ daysToKeep?: number }`        | Deletes todos completed (`completedAt`) more than `daysToKeep` days ago (0 to 36500, default 30); returns `{ deleted, daysToKeep }` |
| `todo-summary` | `{ includeCompleted?: boolean }` | Counts todos; returns `{ total, completed, pending }`. `includeCompleted` is only logged                                            |

Queue one with `todoCleanup.enqueue({ daysToKeep: 45 })` or
`POST /api/v1/jobs`; see [Background jobs](./jobs.md).

## Tests

- `tests/server/app/todos.test.ts`: the CRUD cycle, the update and delete race, and validation, through `app.request()`
- `tests/server/app/web-app.test.ts`: the todo tools through the MCP SDK's client
- `tests/server/app/todo.jobs.test.ts`: the jobs through `enqueue()`, the jobs API and `runTick()`, as the app registers them

## Client

- `apps/web/src/client/pages/todo/` — the `Todos` page and `hooks/useTodos.ts`:
  `useTodos()` (the `TODOS_KEY` query, shown with
  [`QueryView`](./client.md#data-fetching)) and `todosApi`, one function per
  endpoint of `todosContract`. The create form validates with
  `createTodoSchema`, the schema the server parses the body with.
- The page runs each call through `useAction` (`@groot/shell/lib/feedback`):
  it toasts the outcome, words a failure with `describeError` (the server's
  message, an offline sentence, or the action's fallback), ignores a second
  click while one runs, and invalidates `TODOS_KEY`.
- The page is one entry in the `PAGES` list in `apps/web/src/client/App.tsx`,
  which gives it the `/todos` route and its navigation entries.
- `contractClient` sends through `apiClient` (`@groot/shell/lib/api`), which
  unwraps the `{ success, data }` envelope and throws `ApiError`. Lint rule R17
  refuses a call that goes to `apiClient` directly.
