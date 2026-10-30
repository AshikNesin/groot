---
"groot": patch
---

ci: run the design-token check inside the test workflow

`pnpm check:tokens` now runs as a step of `.github/workflows/test.yml`, and the
separate `check-design-tokens.yml` workflow (whose path filters had to be
policed by `pnpm check:coverage`) is gone. `check:coverage` now only guards the
declared test ownership map. `uiSourceRoots()` leaves `.groot/lib/patterns.ts`;
the token checker owns its UI roots (`packages/*/src`, `apps/*/src/client`).
