---
"groot": minor
"@groot/core": minor
---

A public feature names each of its routes that answers a signed-out caller: `defineFeature({ access: "public", open: ["POST /login"], … })`. Every other route of it needs `requireSession`, `requireAdmin` or `adminAuthMiddleware` before it. `createApp()` reads the route table, wildcards and patterns such as `/by/:tag{[a-z]+}` included. It does not boot when a route has no guard and no name in `open`, or when `open` names a route that is not open. So a feature made public by mistake fails the typecheck and every server test, in a child project too.

- The boot also refuses two features with one name or one path, and a `base` or `path` that does not start with `/`.
- `openRoutes(router)` from `@groot/core/open-routes` lists the routes of any router or app that have no guard before them. Use it in a test of your own app.
- `tests/server/core/app-features.test.ts` also finds a feature that no file imports in `packages/<name>/src`, and in `.tsx`, `.mts` and `.cts` files. In a child project it leaves out the kit's packages, because you list only the kit features that you need.
- R18 also reports `routes` in an options variable, a spread or a quoted key, and an app reached through a cast, an alias or a namespace import. Only a file named `entry.*` may answer `*`, because it serves the client. In a child project these are warnings, as the rest of R18 is.
