---
"@groot/core": major
---

Dead surface removed.

- **Breaking:** the `@groot/core/auth`, `@groot/core/passkey` and `@groot/core/settings` entrypoints (barrel re-exports) are removed; nothing imported them. Import the modules directly: `@groot/core/auth/auth.routes`, `@groot/core/passkey/passkey.service`, `@groot/core/settings/app-settings.schema`, etc.
- **Breaking:** `created()` is removed from `@groot/core/utils/api-response.utils`; use `ok(c, data, 201)`.
- **Breaking:** the `NewUser`, `NewPasskey` and `KvRow` type aliases are removed from `@groot/core/database/schema` (no readers); use `typeof users.$inferInsert` and friends where needed.
- `parseParams` and the `Middleware` type stay: the storage routes validate folder params with `parseParams`, and downstream apps type middleware with `Middleware`.
