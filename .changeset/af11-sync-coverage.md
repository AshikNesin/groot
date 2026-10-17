---
"groot": patch
---

fix(sync): derive kit-test sync classification from a declared ownership map

Sync classification used directory-name pattern lists that encoded an obsolete layout: `tests/server/core` and `shared` no longer exist, while the real suites (`tests/server/server`, `api`, `prisma`) fell through to drift, so a kit bug fix could sync without its regression test. Test paths now classify from a declared area→owned-source map (`TEST_AREA_OWNERSHIP` in `.groot/lib/patterns.ts`); the three recorded paths (worker, adapter-parity, schema-parity) classify as sync again, and child-owned `apps/web/src` stays out.

The same map now owns the UI source roots the design-token check scans, and a new `check:coverage` script fails when a workflow path filter references a directory that no longer exists, so a renamed directory can no longer silently unschedule the check that guards it. Runs on every PR in test.yml (the token workflow is itself path-filtered, so it cannot guard its own filters).
