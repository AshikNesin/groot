---
"@groot/core": minor
---

feat(core): `routeBodyLimit(bytes, { onError })` words its own refusal

A route that owns its body limit can now answer an oversized body itself, in
place of Hono's bare 413: throw `Boom.entityTooLarge("Files can be up to 25
MB.")` from `onError` and the app's error handler words it like any other
refusal. Routes that needed a worded 413 no longer have to fall back to the
deprecated `uploadPaths` option with their own `bodyLimit`.
