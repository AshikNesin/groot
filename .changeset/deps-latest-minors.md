---
"groot": patch
"@groot/core": patch
"@groot/jobs": patch
"@groot/ui": patch
---

chore(deps): take the latest compatible releases

Vite+ 1.5 with Vitest 5.1, hono 4.13, jose 6.2.15, motion 14.10, Tailwind
4.3.5, wrangler 4.158 and jsdom 31. `@earendil-works/pi-ai` stays at 1.4.0:
1.5.0 drops `Type`, `TSchema` and `Static` from its `compat` entry, which
`@groot/ai` imports.
