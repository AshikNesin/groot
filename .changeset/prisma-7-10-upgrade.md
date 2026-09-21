---
"groot": patch
"@groot/core": patch
---

Upgrade Prisma ORM from 7.8.0 to 7.10.0 (prisma CLI, @prisma/client, @prisma/adapter-pg, @prisma/adapter-better-sqlite3)

7.9/7.10 are fix-and-feature releases within the 7.x line — no code changes were required (schema, prisma.config.ts, driver-adapter wiring, and generated-client imports all unchanged). Notable fixes that land with the bump: unique-constraint violations from nested writes now report the right `modelName` (P2002) including `@@map`/`@@schema` models, batched `findUniqueOrThrow()` misses correctly reject with P2025, parameter-chunked statements execute atomically with rollback, `@prisma/adapter-better-sqlite3` maps the full `SQLITE_BUSY` family to typed errors, and `@prisma/adapter-pg` preserves constraint names in P2002 errors. Also relevant to this repo: the `prisma generate` opt-in agent-skills prompt is skipped in npm lifecycle scripts (this repo generates via `postinstall`), and the transitive `fast-uri` audit advisory is patched.

`pnpm-workspace.yaml` adds a one-line `trustPolicyExclude` for `prisma@7.10.0`: that release was published without an npm provenance attestation after a broken publish-token incident on Prisma's side (see the `7.10.0-integration-fix-prisma-publish-token` dist-tag), which trips this repo's `trustPolicy: no-downgrade` guard. Verified benign — official `latest` tag, matching git tag and release notes, registry signatures intact — and scoped to that exact version so the exclusion dies with the next release.
