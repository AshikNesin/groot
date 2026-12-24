---
"groot": minor
"@groot/core": patch
"@groot/shell": patch
---

New lint rule R17: call an API through `contractClient(contract)`, never through
`apiClient`. `apiClient.onUnauthorized` stays allowed, and so do tests.

In a child project R17 is a warning, so `pnpm check` still passes. It prints one
line for each place in your own code that uses `apiClient`. The next major
of `groot` makes it an error. In groot itself it is an error now.

To upgrade a child project:

1. Add R17 to the rule table in your `AGENTS.md`, or the "Rule table" gate fails:
   "An API slice's server and client share one `defineContract()`, never raw
   `apiClient`."
2. Before that major, move each slice that R17 names, in any order. Write its
   `defineContract()` in the slice's `*.schema.ts`, answer it with
   `contractRoutes()`, and replace each `apiClient` call with the function that
   `contractClient()` gives. `docs/features/todos.md` shows each step.
3. A contract cannot send a request header of its own (a step-up token). Keep
   such a call on `apiClient`, under
   `// oxlint-disable-next-line repo/no-raw-api-client -- <why>`.

If your todos slice, or one copied from it, has `createdAt: z.string()` in its
response schema, make it and `updatedAt` `z.string().nullable()`. One row with a
date that cannot be read otherwise makes the whole list a `500`.

When an answer does not match its contract, the `500` carries no cookie that the
handler set, so a sign-in that fails this way leaves no session behind.

- `POST /auth/logout` clears the session cookie with the attributes it was set
  with (`HttpOnly`, `SameSite`, and `Secure` in production).
- `POST /passkey/login/verify` answers `400` when the credential id in `response`
  is missing or not text. It was a `500` or a `401`.
