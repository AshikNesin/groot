---
"groot": patch
"@groot/shell": patch
"@groot/core": patch
---

fix(shell): report a failed sign-out, and show unknown storage dates as "-"

Signing out still ends the local session when the server call fails, but
`logout()` now rejects on a network error or 5xx (a 4xx still resolves), and
`useSignOut` shows a "Sign out failed" toast, since the server session may
still be active. `FileInfo.lastModified` is `string | null`: folders, and
files whose adapter gives no mtime, are `null` instead of the 1970 epoch, and
the storage page shows "-" for them. The storage page hides its folder trail
at the root. Login and Setup validate with `loginSchema` and
`createUserSchema` from `@groot/core/auth/auth.schema` instead of copies. The
migrations guide notes two SQLite table-rebuild traps, and
`check-design-tokens` resolves the repo root with `fileURLToPath`.
