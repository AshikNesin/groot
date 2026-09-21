---
"@groot/core": minor
"@groot/jobs": patch
"@groot/ui": minor
---

feat: restore child-project primitives removed by the v2.6.0 dead-code audit

The v2.6.0 simplification pass verified "zero importers" via the in-repo
import graph — the right bar for app code, the wrong bar for a boilerplate's
shipped surface. Child projects (nesins-finance being the reference fork)
consumed these within months of forking, and their removal forces every
consumer to vendor copies that then drift. Restored on proven child-project
demand:

- `@groot/ui`: `alert`, `select`, `pagination`, `tooltip` primitives and
  barrel exports (select alone had 30 importers in the first child project).
  The barrel now documents that this package is the component kit shipped to
  child projects — absence of in-repo importers is not dead code.
- `@groot/core/logger`: `logPerformance` (duration-escalating performance
  record) and the breadcrumb subsystem (`addBreadcrumb` /
  `getBreadcrumbs` / `clearBreadcrumbs`, context wiring, `buildErrorContext`
  attachment) — used by child projects' job and ingestion instrumentation.
- `@groot/core/storage`: `copyFile` (404-guarded object duplication for
  workflow/template-style derived files).

`@groot/jobs` worker now emits a `logPerformance` record per completed/failed
job (real in-repo consumer; slow jobs escalate to `warn` at >5s), and each
restored surface ships with tests: breadcrumbs (context isolation, 50-cap),
logPerformance (level escalation, record shape), copyFile (happy path, 404,
independence), and Alert/Select/Pagination/Tooltip component tests.

Not restored (no child-project demand, pure aliases): `createLogger` (use
`logger.child`), `parseLimit`, the storage DTO type aliases, and the 16
date helpers removed from `@groot/shell/lib/date.utils`.
