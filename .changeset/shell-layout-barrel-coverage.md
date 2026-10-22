---
"@groot/shell": patch
---

Import `Settings`'s `PageLayout` from the case-safe `@groot/shell/components/layout/index` barrel instead of the deep file. 129a729 fixed a macOS case-collision (bare `@groot/shell/components/layout` resolves to `components/Layout.tsx`) by moving the last two barrel importers to deep paths, which dropped the `layout/index.ts` barrel from every typechecked program and turned the typecheck-coverage guard red (`183/184`). The barrel is documented public kit surface (docs/guides/development.md), so it stays shipped and re-enters the typecheck graph through a real import.
