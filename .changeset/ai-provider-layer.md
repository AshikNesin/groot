---
"groot": minor
"@groot/ai": major
"@groot/core": minor
---

`@groot/ai` takes over tiny-agents' provider layer, and `AIClient` is rebuilt on it. New: provider accounts and model rows (`buildProviders`, `createModelCatalog` with roles the app declares, extra provider kinds), a `tiny-ai-gateway` kind that sends `X-App-Name`, model discovery and endpoint detection at `@groot/ai/discovery`, and test calls. PDFs now reach Claude as `document` blocks on every route, `generateObject` forces the tool where the model allows it and reads JSON written as text, and a file the model cannot read is refused before sending.

**Breaking:** `new AI({ provider, model, apiKey, baseUrl, headers })` becomes `new AI({ account, model, appName })`. Build the account with `gatewayAccount(env)` or `providerAccount({ kind, baseUrl, apiKey: () => key })`; no key is read from `process.env` any more. `resolveModel`, `@groot/ai/model`, `AnyModel` and the `provider`, `reasoning` and `input` options are gone (pass `model: { upstreamId, reasoning, imageInput }`), `raw()` returns `{ models, model, validateToolCall }`, and `registerFauxProvider` is replaced by `createFauxAI`. pi-ai is pinned to 1.6.0. `@groot/core`'s env gains the optional `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`.
