---
"@groot/shell": patch
---

Fix the JSON editor crashing on mount with "Unrecognized extension value in extension set": pnpm overrides now keep one copy of each `@codemirror/*` core package (the root pinned `@codemirror/state` 6.7.0 while `@codemirror/view` resolved 6.7.1). Switch from `@tailwindcss/postcss` to `@tailwindcss/vite` so the Inter font files from `@fontsource-variable/inter` are bundled; under PostCSS their relative `url()`s never resolved and production served `index.html` in their place.
