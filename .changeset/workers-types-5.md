---
"groot": patch
"@groot/core": patch
---

chore(deps): `@cloudflare/workers-types` 5

The v5 typings declare R2's `list({ include })`, so the R2 adapter types its
list options as `R2ListOptions` instead of relying on an untyped object.
