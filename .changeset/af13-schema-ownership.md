---
"groot": patch
"@groot/core": patch
---

Make migration ownership checkable: add `pnpm check:schema` (SQLite honker diff and Postgres pg-boss containment), a boot-time Prisma provider assertion, and remove the dead `DATABASE_ENGINE` selectors in favor of `DATABASE_URL` plus `pnpm prisma generate`.
