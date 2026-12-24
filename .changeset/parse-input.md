---
"groot": minor
"@groot/core": minor
---

`parseInput(input, schema)` is exported from
`@groot/core/utils/controller.utils`. It validates any input the way `parseBody`
and `parseQuery` do, with the same `400`. In a handler of `contractRoutes`, use
it for a route param that needs a schema, and name the param:
`parseInput({ id: params.id }, schema)`. Renaming the param in the contract then
fails the typecheck, which `parseParams(c, schema)` cannot do.
