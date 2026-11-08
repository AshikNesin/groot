---
"groot": patch
---

chore(deps): `@hono/node-server` 2

2.0 drops Node 18 (groot requires Node 24) and the Vercel adapter (unused);
the API the Node entry uses (`serve`, `getRequestListener`, `serveStatic`) is
unchanged. 2.1.x hardens `serveStatic`: it serves only GET and HEAD, and
rejects paths that still hold `%` after decoding or contain a raw backslash.
