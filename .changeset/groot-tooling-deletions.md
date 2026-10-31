---
"groot": minor
---

refactor(groot): drop the resolve-time package.json merge and migrate-layout

`pnpm groot:resolve` no longer re-runs the deterministic `package.json` merge.
Sync already applies it, and a `package.json` only reaches the conflict
manifest when that merge cannot run (invalid JSON or a non-object managed
section), so resolve now hands it to the pi agent like any other file, and the
pi CLI is checked once up front. The merge itself moves to
`.groot/lib/package-json-merge.ts`.

`.groot/migrate-layout.ts` (the one-time pre-2.0 layout and Prisma migration)
is removed. Projects still on the pre-2.0 layout can run it from the v2.4.1
tag; see "Upgrading a pre-2.0 project" in `docs/guides/sync.md`.
