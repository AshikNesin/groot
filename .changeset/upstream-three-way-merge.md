---
"groot": minor
---

refactor(groot): run groot:upstream through the sync engine

`pnpm groot:upstream` now three-way merges each locally changed synced file
onto groot HEAD, with the last sync as the base (read from
`refs/groot/baseline` like sync does, else groot at `last_sync.commit`),
instead of copying the child's file over groot. Groot's changes since the
child last synced are kept. Files where both sides changed the same lines are
listed as conflicts and left out of the PR; run `pnpm groot:sync` first.
Files groot has deleted since are listed and skipped, and `--all` takes every
file that merges cleanly. Sync, resolve and upstream now share one merge-base
lookup and conflict-manifest schema in `.groot/lib/sync-state.ts`.
