---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

Auth (`/api/v1/auth`) and passkeys (`/api/v1/passkey`) have one contract each,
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
