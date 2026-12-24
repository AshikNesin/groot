---
"groot": minor
---

`pnpm verify` runs every check the Tests workflow runs, on the working tree with its uncommitted and untracked files, and the workflow runs only `pnpm verify`. New in it: the gitleaks scan, the production build, the runtime dependency closure, the Workers dry run and `pnpm check:boot`, which boots the build with only production dependencies installed. A child project with its own copy of `test.yml` or its own `verify` script replaces its check steps with one `pnpm verify` step and sets `verify` to `node scripts/gates.mjs`; `pnpm check:coverage` names what is left to change.
