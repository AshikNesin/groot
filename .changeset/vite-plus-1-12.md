---
"groot": patch
"@groot/shell": patch
"@groot/ui": patch
---

Upgrade Vite+ from 1.5.0 to 1.12.0 (Vite 8.4.5, Rolldown 1.5.1, Oxlint 1.99, Oxfmt 0.84, Vitest 5.1.2, tsrs 7.1). Type-aware lint now runs on tsrs, and `pnpm typecheck` uses `tsrs --fast` instead of `tsc`. Storage and query helpers await action results directly, and the fluid shape transition still forces a layout read before it animates.
