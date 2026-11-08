---
"groot": patch
---

fix(checks): static gates a child project can pass

- **Doc references** skip the docs a child syncs from groot (`docs/**`,
  `.agents/skills/**` outside its `additional_exclusions`): they describe
  groot's tree and are checked here. The child's own docs are still checked.
- **Typecheck coverage** also counts the projects in a child's `typecheck:app`
  script (`tsc --noEmit -p tests/worker`), run by the new "Typecheck (app
  projects)" gate and by `pnpm typecheck`; groot defines none.
- The sign-in rate-limit test creates a user first, so a child whose first
  sign-in creates the owner still sees 401s.
