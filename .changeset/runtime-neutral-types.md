---
"groot": minor
"@groot/core": major
---

Server code that also runs on Workers can no longer use transactions or Node modules by mistake.

**Breaking:** `Database`, the type of `db`, no longer has a callable `transaction()`, because D1 has none. Calling it is a type error that names the alternatives. Lint rules R2 (no `node:` imports) and R7 (no transactions) now cover all of `packages/` and `apps/web/src/server/`. Before, R2 covered only `packages/core/src` and R7 only `packages/*/src`.

To upgrade:

- An app that runs on Workers replaces each `db.transaction()` with one statement, a compare-and-set update or an idempotent retry, and moves `node:` imports to `apps/web/src/server/db/node.ts` or `entry.node.ts`.
- An app that runs only on Node deletes `apps/web/src/server/entry.worker.ts`, which lifts R2 and R7 from its server code, and calls the new `nodeDb()` from `@groot/core/database/node` where it called `db.transaction()`.
- A package of your own under `packages/` that imports `node:` modules fails R2, even in an app that runs only on Node. Add it to `NODE_FILES` in `scripts/lint/boundaries.ts` as `packages/<name>/**`, or move the code to `apps/web/src/server/`.
- A helper that takes `db` as drizzle's `BaseSQLiteDatabase` takes `Database` instead.

Some transactions still compile and pass lint, and then fail on D1: one through `db as any`, `db as BaseSQLiteDatabase<...>` or a cast that reaches `$client`, and a raw ``db.run(sql`BEGIN`)``.
