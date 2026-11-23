---
"@groot/core": patch
---

The app's default body limit no longer disappears for a whole request just
because one matched route declares its own. Hono runs every handler that
matches a path, so a route _without_ a limit that shared a path with a
`routeBodyLimit` route, and was registered first, answered with no limit at
all. The default now stays for such a request, as a ceiling at the largest
limit a matched route declared. A route whose own limit runs first is still
handed to it, so its `onError` wording is unchanged.
