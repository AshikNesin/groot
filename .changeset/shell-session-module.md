---
"@groot/shell": major
---

One client session module; `@groot/shell/lib/api` is pure transport. The transport and the session store no longer import each other, and the sign-in rules live in one place.

- **`apiClient`** no longer knows about sessions. New `apiClient.onUnauthorized(handler)` reports every 401 as `{ path, sentAt }` and returns an unsubscribe function; the session store installs it. Removed `apiClient.login()`, `apiClient.logout()` and `apiClient.getCurrentUser()`: call `useAuthStore.getState().login()` / `.logout()` / `.checkAuth()`, or `apiClient.post("/auth/login", …)` and `apiClient.get("/auth/me")` directly.
- **`useAuthStore`** (`@groot/shell/store/auth`) owns sign-in (password or passkey), sign-out, the current user and the 401 rule. `user`, `isAuthenticated`, `hasCheckedAuth`, `generation`, `login`, `loginWithPasskey`, `logout`, `checkAuth` and `clearAuth` keep their names. Changes: `login()` and `loginWithPasskey()` resolve with the user; `loginWithPasskey()` takes no `email` (nothing passed one); `logout()` never rejects; the unused `isLoading` and `error` fields are gone. A 401 now clears the session only when it answers a request sent during the current session, instead of skipping `/auth/me`, `/auth/login` and the `/login` page by path.
- **`SessionUser`** (`{ id, email, name }`) is exported from `@groot/shell/store/auth`, declared once.
- **`loginErrorDescription(error, fallback)`** lives in the session store and is re-exported from `@groot/shell/pages/auth/Login`. It reads `ApiError.status`, so a rejected password now shows "Invalid email or password." (the 401 branch never fired after the move to `fetch`); a `TypeError` reads as a network failure, and a cancelled WebAuthn prompt gets its own wording.
- **`passkeyService.loginWithPasskey()`** is removed from `@groot/shell/services/passkey`: use `useAuthStore.getState().loginWithPasskey()`.
- Login page copy no longer mentions Express, S3 or audit logs.
