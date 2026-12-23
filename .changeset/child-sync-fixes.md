---
"groot": patch
"@groot/core": patch
"@groot/ui": patch
---

Fixes found while syncing a child project.

- `SearchSelect` takes an `id`, so a `<label htmlFor>` can name its trigger.
- `check:action-pinning` also checks actions in a sub-path of their repo
  (`gradle/actions/setup-gradle@v4`), which it skipped.
- The synced setup tests no longer call the jobs API, which not every child
  project mounts.
- The comments on `CORS_ALLOWED_ORIGINS` and the docs on `logout()` match what
  the code does.
