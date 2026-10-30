---
"@groot/core": major
---

One boot sequence for the entries, the scripts and the tests.

- **Breaking:** the `prettyLogs` bootstrap option is removed (it had no effect worth keeping: pretty is now simply on outside production). `hasDb()` is removed from `@groot/core/database` (no callers).
- The app owns the boot sequence: `startWebApp(runtime)` in `apps/web/src/server/app.ts` runs `bootstrap()` with the app config, registers job handlers and returns the HTTP app. Both entries shrink to building their adapters, and `scripts/seed.ts` and `tests/e2e/global-setup.ts` share one `seed()`.
- **Breaking (app-level, not kit):** `GROOT_MIGRATIONS_DIR` is gone; `openDatabase(url)` in `apps/web/src/server/db/node.ts` is the one place that knows the migrations folder (`apps/web/drizzle` in the repo, `dist/server/drizzle` next to the bundle), used by the Node entry, `scripts/db-migrate.ts`, `scripts/seed.ts` and the test setup.
- `registerJobHandlers()` is no longer exported from `apps/web/src/server/app.ts`; `startWebApp()` runs it.
