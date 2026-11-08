---
"groot": patch
---

fix(checks): the changeset gate in a child project covers only its own paths

`pnpm check:changesets` in a child (a repo whose `.groot/boilerplate-sync.json`
names another boilerplate) no longer asks for changesets for synced
`packages/**` and `.groot/**`: groot versions those. A sync branch passed only
with a `.no-release/` reason before. The child's `apps/web/drizzle` is still
covered.
