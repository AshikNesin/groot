---
"groot": minor
---

feat(ci): one static gate list, boundary lint rules, doc and migration checks, a frozen test clock and dead-code checks

- **One gate list.** `scripts/gates.mjs` holds every static check;
  `pnpm verify:static` runs it locally and the Tests workflow runs it in CI
  (`pnpm verify` adds the test suites). `pnpm check:coverage` fails a check
  that runs outside the list.
- **Boundary lint rules R1–R9** (`scripts/lint/boundaries.ts`, run by
  `pnpm check`): packages never import `apps/`, core stays runtime-neutral, no
  raw `process.env`, `cn` from `@groot/ui/lib/utils`, breadcrumbs through
  `Breadcrumbs`, no transactions in packages, only `bootstrap()` sets `db` and
  no second database driver (the D1 entry is a driver home), and only the
  session guard throws `sessionInvalid()`. `no-unused-vars` is an error.
- **AGENTS.md is a rule table** pairing each rule with its enforcer;
  `check-rule-table.ts` keeps it in step with the lint ids.
- **New gates.** `pnpm check:doc-refs` (paths, links and scripts docs name
  exist), `pnpm check:migrations-immutable` (no edit to a migration on main;
  the generated `apps/web/drizzle/index.ts` is exempt), `pnpm check:dead`
  (knip), and the kit export guard now fails a removed named export unless
  `scripts/kit-export-removals.json` approves it.
- **Changesets gate.** Only changesets and `.no-release/` reasons the branch
  adds count, a changeset naming a package outside the workspace fails, and
  the root package is read from `package.json`.
- **Tests.** `pnpm typecheck` compiles every test (server, client and e2e,
  incrementally). Both setups freeze `Date` at `FIXED_NOW`
  (`tests/test-clock.ts`); wait with `until()` / `eventually()` from
  `tests/server/fixtures/until.ts`. Both files now sync to child projects, and
  `tests/server/checks` and `tests/server/scripts` sync with `scripts/**`.
- **Hooks.** Pre-push runs `pnpm typecheck`; pre-commit skips gitleaks when it
  is not installed (CI scans every PR and push with a pinned gitleaks through
  `scripts/secret-scan.sh`). The hook stubs in `.vite-hooks/_` are tracked and
  `core.hooksPath` is relative, so every worktree runs its own hooks.
- **Sync tooling.** Temporary clones use `mkdtemp`, so two in the same
  millisecond (or under the frozen clock) no longer share a directory.
