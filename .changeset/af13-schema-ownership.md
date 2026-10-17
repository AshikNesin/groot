---
"groot": patch
"@groot/core": patch
---

Make migration ownership checkable: add `pnpm check:schema` (SQLite honker diff and Postgres pg-boss containment), a boot-time provider assertion in `@groot/core` that fails fast when the generated Prisma client's engine contradicts `DATABASE_URL`, and remove the dead `DATABASE_ENGINE` selectors in favor of `DATABASE_URL` plus `pnpm prisma generate`.
