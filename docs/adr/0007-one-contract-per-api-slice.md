# ADR 0007: One contract per API slice, not Hono RPC

- Status: **accepted**
- Date: 2026-12-24

## Context

The client named each response type itself, in `apiClient.get<Todo[]>("/todos")`,
at about 50 call sites. Nothing checked that type, the path or the body against
the server. Four seeded mistakes passed the typecheck, the lint and the dead
code check: a renamed response field, a changed response shape, a wrong path and
a wrong body.

## Decision

- **Each slice declares a contract** (`defineContract` in
  `@groot/core/contract`): its base path and, by name, each endpoint's route,
  request schemas and response schema.
- **The server answers it with `contractRoutes`, the client calls it with
  `contractClient`.** Neither repeats a path, a status or a type.
- **The contract is a value that both sides import**, from the slice's
  `*.schema.ts`. Lint rule R14 keeps server code out of every such module.
- **A response is parsed on its way out**, with the schema in `json(schema)`. The
  typecheck finds a field that is missing or renamed, but not one that is extra:
  a handler that returns whole `users` rows fits `{ id, email }[]`. With
  `z.object()` the parse drops what the schema does not name, such as the
  password hash.
- **A schema that cannot work is a type error.** A query, a form and JSON each
  carry less than Zod can describe, so `defineContract` refuses the rest.
- **File and stream responses are only partly inside.** `returns: bytes` covers
  the path and the query. The handler builds the `Response` itself.

## Alternatives considered

- **Hono RPC** (`hc<typeof routes>`). It accepted a wrong body, because it does
  not see `parseBody`, and it pulled server code into the client typecheck.
- **A type-only contract**, called as `api("PUT /todos/:id", …)`. It adds nothing
  to the bundle, but the caller must know which routes answer with bytes or
  nothing and which take a form. The value contract added 0.5 kB gzipped to the
  client, `contractClient` included.
- **An exact-type check on the handler's return**, in place of the parse. It
  costs nothing at run time and refused `db.select().from(users)`. It passed the
  same rows returned through a service typed `Promise<Account[]>`, which is how
  this repo writes services.

## Consequences

- Every slice of the kit has a contract. Lint rule R17 refuses any use of
  `apiClient` but `onUnauthorized` outside `contractClient` and the tests. In a
  child project it only warns until groot's next major, because the project's own
  slices still call `apiClient`.
- Each response needs a schema, not only an interface. Use `z.custom<T>()` and
  `z.looseObject()`, which drop nothing, only for JSON that a library defines,
  such as WebAuthn options, or for one column, which has no fields to drop.
- One row that fails its schema makes the whole list a `500`. Before, the client
  got that row as it was. A response schema has to allow what the table can hold,
  or the service leaves the bad row out and logs it.
- **Number and date columns are sent as the row holds them.** SQLite keeps what
  was written, whatever the column's type, and JSON turns `Infinity` and a date
  that cannot be read into `null`. So a date is `z.string().nullable()`, as in
  todos and accounts, and a number that code can set is `z.number().nullable()`.
  Where a published type has to stay `string` or `number`, as in jobs, use
  `z.custom<string>()` or `z.custom<number>()`, which check nothing. Fields that the
  schema does not name are still dropped. Passkeys, MCP keys and app connections
  are stricter: their services format the dates, and that throws on one that
  cannot be read, as it did before they had a contract.
- A plain `z.union` of objects answers with the first shape that fits, and drops
  the fields that only a later one names. Use `z.discriminatedUnion()`.
- Parsing adds 0.5 to 1.3 ms to `GET /todos` with 1,000 todos, a request of 7 to
  11 ms. That is the range of the median difference in several runs on a busy
  4-core machine. Each run sent 200 requests to a server with the parse and 200
  to one without, in turn.
