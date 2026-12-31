---
"groot": patch
---

A file named `*.internal.ts` or `*.internal.tsx` is now private to its package. `scripts/check-kit-exports.ts` leaves it out of the public surface and needs no `exports` entry for it, and lint rule R19 fails an import of one by package name or from another package. A child project that already has a file with that suffix must import it by a relative path from inside the same package.
