---
"@groot/core": patch
"@groot/jobs": patch
---

refactor(date): use dayjs for date/time arithmetic and part extraction

Replace manual `Date` arithmetic (`new Date(Date.now() ± ...)`, `new Date(now.getTime() ± ...)`) and UTC date-part extraction in `@groot/core` (KV TTLs, MCP OAuth/API key expiries, ZIP MS-DOS timestamps) and `@groot/jobs` (retry delays, active job timeouts, housekeeping cutoffs) with `dayjs`, and declare `dayjs` in `@groot/jobs` dependencies.
