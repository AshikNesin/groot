# No-release reasons

A branch that changes a managed surface (`packages/*/src`,
`packages/*/package.json`, `apps/web/drizzle`, `.groot/`) needs a changeset
naming each affected package, or a reviewed reason here for a docs-only or
internal change: any non-empty `.md` file the branch adds, saying why the change
ships without a version bump. `pnpm check:changesets` enforces it.

Only reasons the branch itself adds count; one merged by an earlier branch
covers nothing. This README is never read as a reason.
