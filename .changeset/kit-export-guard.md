---
"groot": minor
---

The kit export guard covers every kit package. `scripts/check-kit-exports.ts` lists each name of each module that a `@groot/*` package's `exports` map reaches, on the base and in the working tree, and fails when a name, a value or an entrypoint is gone, unless the base already marks it `@deprecated` and the branch adds a changeset that names the package `major`. It used to compare `@groot/ui` and `@groot/jobs` only. `scripts/kit-export-removals.json` is for an export that never shipped in a release, and every entry needs a `reason`. Removals are still checked in groot, not in a child project.

The guard no longer reads `tests/kit-consumers/consumer.tsx`, so a new entrypoint needs no import there. A child project's copy of that directory does not sync. If "Typecheck coverage" names a kit file after a sync, set `"include": ["./consumer.tsx", "../../packages/*/src"]` in `tests/kit-consumers/tsconfig.json`; the imports that only listed entrypoints can then go.
