---
"groot": patch
---

`groot:sync`, `groot:upstream` and `groot:resolve` know which files the last sync covered.

- `groot:sync` records the patterns it ran in `last_sync.rules` of `.groot/boilerplate-sync.json`. When the patterns or your `additional_exclusions` change, it examines only the paths that are new to them. A file that you keep at an older groot version on purpose stays as it is.
- `groot:upstream` no longer offers a file that is identical to a version groot shipped, nor one that the last sync did not cover.
- `groot:resolve` shows both sides of a file that had no common version. It could take the file for resolved and drop groot's changes.
- A checkout with `core.autocrlf=true` no longer turns every file into a local change.
- `pnpm typecheck` covers `.groot/` and `scripts/`. A type error in a script of your own now fails it. Your `scripts/seed.ts` is covered only through a file that imports it, as `tests/e2e/global-setup.ts` does.
