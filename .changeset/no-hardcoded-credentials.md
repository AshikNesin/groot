---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

No credential is hardcoded in the repository or its development defaults.

- Unset development `JWT_SECRET_KEY` and `ADMIN_AUTH_KEY` values are now
  generated randomly per process instead of fixed `dev-only-*` literals.
  Production still requires both to be set. Set them in `.env` for development
  sessions or admin API keys that survive a restart.
- `scripts/seed.ts` seeds only the three todos; no demo account or password is
  created. On a fresh database `/login` sends you to `/setup` to create your
  first account.
- The login page no longer prefills or displays demo credentials, and
  `.dev.vars.example` ships empty secret values with generation instructions.
- The gitleaks gate also scans the whole working tree, so a credential that
  predates the pushed commit range or sits in an untracked file fails `pnpm
  verify`. Changelogs are allowlisted because the built-in generic-api-key rule
  false-positives on prose there.
- E2E tests and the verify-groot harness create a fresh random-password admin
  through `/api/v1/auth/setup` instead of signing in with a committed demo
  account.
