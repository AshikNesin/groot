---
"groot": minor
"@groot/core": major
---

**Breaking:** the sign-in, JWT and cookie names deprecated in core 2.2 are gone, and so is the `uploadPaths` option. Replace each:

- `login(data)` (`@groot/core/auth/auth.service`): `startSession(c, await authenticate(data))`, with `authenticate` from the same module and `startSession` from `@groot/core/session`.
- `createFirstUser(data)` (`@groot/core/auth/auth.service`): `startSession(c, await setupFirstUser(data))`, with `setupFirstUser` from the same module.
- `verifyAuthentication({ response })` (`@groot/core/passkey/passkey.service`): `startSession(c, await authenticatePasskey({ response }))`, with `authenticatePasskey` from the same module.
- `jwtAuthMiddleware` (`@groot/core/middlewares/jwt-auth.middleware`): `requireSession` from `@groot/core/session`.
- `generateToken` (`@groot/core/utils/jwt.utils`): `signSessionToken` from `@groot/core/session/token`.
- `verifyToken` (`@groot/core/utils/jwt.utils`): `verifySessionToken` from `@groot/core/session`.
- `jwtExpiresInMs` (`@groot/core/utils/jwt.utils`): `sessionLifetimeMs` from `@groot/core/session/token`.
- `setAuthCookie` (`@groot/core/utils/auth-cookie.utils`): `startSession` sets the cookie. Alone, `setSessionCookie` from `@groot/core/session/cookie`.
- `clearAuthCookie` (`@groot/core/utils/auth-cookie.utils`): `endSession` from `@groot/core/session` clears it. Alone, `clearSessionCookie` from `@groot/core/session/cookie`.
- `extractAuthToken` (`@groot/core/utils/auth-cookie.utils`): `requireSession` reads the token. Alone, `readSessionToken` from `@groot/core/session/cookie`.
- `createApp({ uploadPaths })`: put `routeBodyLimit(bytes)` from `@groot/core/middlewares/body-limit.middleware` on the upload route.

`startSession` returns the `{ token, user }` that the old sign-ins returned. With no request at hand, `issueSession(account)` from `@groot/core/session/token` returns it without setting a cookie. The `skip` argument of `defaultBodyLimit` is now deprecated.
