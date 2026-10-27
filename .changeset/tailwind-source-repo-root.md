---
"@groot/shell": patch
---

Fix the sidebar losing its layout after the switch to `@tailwindcss/vite`: that plugin scans for classes from Vite's root (`apps/web`), so classes used only in `packages/*` were dropped from the CSS. The shell stylesheet now sets Tailwind's source base back to the repo root.
