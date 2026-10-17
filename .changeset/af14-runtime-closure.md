---
"groot": patch
---

fix(build): give the production artifact one dependency owner

The emitted server bundle imported `@prisma/client` runtime subpaths while `@prisma/client` sat in devDependencies, so a production-pruned install had no owner for the code the bundle loads at boot. The client is now a root dependency, and a new `check:closure` script asserts every external bare import in the real build's esbuild metafile resolves to a root production dependency, a Node builtin, or a tested exemption (the dev-only vite-plus dynamic import). CI builds then boots a production-pruned copy of the artifact and requires the `/health` endpoint to answer.
