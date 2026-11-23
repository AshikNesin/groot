---
"@groot/core": patch
---

The PBKDF2 iteration count for password hashes is
`config.auth.passwordIterations` (default `100_000`), where it was a constant.
Cloudflare Workers caps PBKDF2 at 100,000, so that stays the default. A
deployment on Node only can raise it in its config; `apps/web/src/server/config.ts`
explains when that is safe.

A hash stores the count it was made with, so one from another count still
verifies, and the next login re-hashes it. No migration is needed. The dummy
hash an unknown email is checked against is now built from the configured
count too. Had it kept the old one, an unknown email would have answered many
times faster than a known one once the count was raised, revealing which
emails have accounts.
