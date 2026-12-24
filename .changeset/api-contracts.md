---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

One contract per API slice, shared by the server and the client. `apiClient`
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
  project, add an R14 row to the rule table in your `AGENTS.md`: "A `*.schema`,
  `wire-types` or contract module imports only `zod` and others like it." If a
  `*.schema.ts` of yours holds Drizzle tables, move them to a `schema.ts`.
- The todos slice uses a contract and is the one to copy.
