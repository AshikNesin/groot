---
"@groot/core": minor
"groot": minor
---

Defaults that failed open now fail closed.

- **`ADMIN_AUTH_KEY` must be at least 32 characters in production**, the same
  floor as `JWT_SECRET_KEY`. It is the only guard on user management and could
  be a single character. The admin routes are rate limited too
  (`config.rateLimits.admin`, 10 per 15 minutes; `ADMIN_RATE_LIMITER` on
  Workers), with their own budget so it cannot lock a person out of login.
- **An empty `CORS_ALLOWED_ORIGINS` allows only the app's own `ORIGIN`**, where
  it used to reflect whichever origin asked. A separate frontend on another
  origin must now list it, as the docs already described.
- **A crash no longer sends its message and stack to the client unless
  `NODE_ENV` is explicitly `development`.** It defaulted to development when
  unset, so a deployment that forgot the variable leaked stack traces.
- A client-supplied `X-Request-Id` is used only if it is a short token of
  letters, digits, `-` and `_`; anything else (ANSI escapes, spaces, very long
  strings) is replaced by a fresh id. It goes into logs and back as a response
  header.
