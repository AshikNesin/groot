---
"@groot/core": patch
---

Add an optional `readiness` probe to `createServer` so apps can gate /health and /ready on async boot work (e.g. an agent store resuming after restart).
