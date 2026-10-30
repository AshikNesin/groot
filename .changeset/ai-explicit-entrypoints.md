---
"@groot/ai": major
---

`@groot/ai` declares its public surface explicitly and sits under the kit guard.

- **Breaking:** the `"./*"` wildcard export is replaced by explicit entrypoints: `@groot/ai` (the barrel: `AI`, `AIClient`, `definePrompt`, `getModelCapabilities`, `maxReasoningEffort`, `resolveModel`, `toPiContext`, `zodToTypeBox`, the types) plus `@groot/ai/{client,capabilities,messages,model,prompt,schema,types}`. Any other deep import path no longer resolves; import the same names from the barrel instead. `scripts/check-kit-exports.ts` now keeps the entrypoints, the source files and the consumer fixture in agreement for `@groot/ai` too.
- Its SDKs (`@earendil-works/pi-ai`, `openai`) are no longer duplicated as root dependencies of the boilerplate; they live only in `packages/ai/package.json`.
- Credentials: unchanged by design — pass `apiKey` (and `baseUrl`/`headers` for a gateway) in the config, or let the SDKs read their own variables from `process.env`. The Cloudflare gateway keys and `DEFAULT_MODEL` are validated in `@groot/core/env` for app code that wants to pass them explicitly; `docs/features/ai-inference.md` shows both.
