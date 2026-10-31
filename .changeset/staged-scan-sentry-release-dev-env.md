---
"groot": patch
"@groot/jobs": patch
---

fix: staged secret scan, one Sentry release, `.env` in dev scripts

- The pre-commit hook runs `gitleaks protect --staged`. Without `--staged`
  gitleaks read the working tree against the index, so already-staged content
  (what the commit contains) was never scanned.
- `vite.config.ts` passes the computed release to `sentryVitePlugin`, so client
  and server source maps upload under the same release when `SENTRY_RELEASE` is
  unset.
- `pnpm dev`, `pnpm db:seed` and `pnpm db:migrate` load `.env` before resolving
  `DATABASE_URL`; a `DATABASE_URL` in `.env` was ignored by the seed step and
  the dev server.
- The client `QueryClient` no longer retries mutations, so a flaky network
  cannot submit a POST twice.
- `pnpm groot:setup` treats portless as required (`pnpm dev` runs through it)
  and installs it by default.
- `@groot/jobs`: a schedule without a timezone shows "Server time" on the
  dashboard instead of "UTC", and the docs comments say what croner does (the
  process time zone: UTC on Workers, `TZ` on Node). The no-handlers log no
  longer names the removed `registerJobHandlers()` export.
