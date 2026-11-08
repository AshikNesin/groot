---
"@groot/core": minor
---

feat(core): one session module, `@groot/core/session`

Starting a session (mint the JWT, shape the user, set the cookie) was spread
over three services and two routers, and the user shape had drifted: passkey
login returned the whole account row minus the password, `createdAt` and
`updatedAt` included. Now:

- **`startSession(c, account)`** mints the token, sets the `token` cookie and
  returns the body every sign-in route sends, `{ token, user }`, typed
  `SignInResponse` in `@groot/core/auth/auth.schema` (the wire type, next to
  `SessionUser`). `user` is exactly `{ id, email, name }` whatever record is
  passed. Password login and first-run setup answer as before; **passkey login
  now returns the same `user` shape** (no `createdAt`/`updatedAt`).
- **`endSession(c)`** clears the cookie; **`requireSession`** is the session
  guard (cookie, else bearer; the account must still exist; sets
  `c.get("user")`). `sessionInvalid()` is private to the module, so only the
  guard can answer 401 `SESSION_INVALID`. `verifySessionToken(token)` checks a
  token outside HTTP.
- The services return the account and the routes sign it in:
  `authService.authenticate()` and `authService.setupFirstUser()` return the
  user, and `passkeyService.authenticatePasskey()` replaces
  `verifyAuthentication()`. `authService.toPublicUser()` is new.
- **Deprecated** (still working, removed in the next major):
  `jwtAuthMiddleware` (use `requireSession`); `generateToken`, `verifyToken`
  and `jwtExpiresInMs` in `utils/jwt.utils` (now `signSessionToken`,
  `verifySessionToken`, `sessionLifetimeMs`); `setAuthCookie`,
  `clearAuthCookie` and `extractAuthToken` in `utils/auth-cookie.utils`;
  `authService.login()`, `authService.createFirstUser()` and
  `passkeyService.verifyAuthentication()`, which still return
  `{ token, user }` without setting the cookie.
- **Removed:** `sessionInvalid` from `utils/jwt.utils`. Lint rule R9 already
  allowed it only in the session guard, so no conforming caller used it.
- Fix: the login comment no longer claims bcrypt hashes are upgraded;
  `verifyPassword` accepts only PBKDF2-SHA256.

Apps: `apps/web/src/server/app.ts` guards the protected sub-app with
`requireSession` from `@groot/core/session`.
