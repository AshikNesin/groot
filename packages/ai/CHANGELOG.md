# @groot/ai

## 1.0.0

### Major Changes

- [`f9e51f0`](https://github.com/AshikNesin/groot/commit/f9e51f0017b68fca20780de78d260125051b8c39) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/ai` declares its public surface explicitly and sits under the kit guard.

  - **Breaking:** the `"./*"` wildcard export is replaced by explicit entrypoints: `@groot/ai` (the barrel: `AI`, `AIClient`, `definePrompt`, `getModelCapabilities`, `maxReasoningEffort`, `resolveModel`, `toPiContext`, `zodToTypeBox`, the types) plus `@groot/ai/{client,capabilities,messages,model,prompt,schema,types}`. Any other deep import path no longer resolves; import the same names from the barrel instead. `scripts/check-kit-exports.ts` now keeps the entrypoints, the source files and the consumer fixture in agreement for `@groot/ai` too.
  - Its SDKs (`@earendil-works/pi-ai`, `openai`) are no longer duplicated as root dependencies of the boilerplate; they live only in `packages/ai/package.json`.
  - Credentials: unchanged by design — pass `apiKey` (and `baseUrl`/`headers` for a gateway) in the config, or let the SDKs read their own variables from `process.env`. The Cloudflare gateway keys and `DEFAULT_MODEL` are validated in `@groot/core/env` for app code that wants to pass them explicitly; `docs/features/ai-inference.md` shows both.

### Patch Changes

- [`1f59d1b`](https://github.com/AshikNesin/groot/commit/1f59d1b2190274f9a9cc362049e3ea4b29f26977) Thanks [@AshikNesin](https://github.com/AshikNesin)! - - `zodToTypeBox` keeps `.describe()` on objects, arrays, enums, literals and optional/nullable/default wrappers; defaulted fields are optional in the generated schema (Zod applies the default); zod 3 arrays are no longer converted to `Any`.
  - Images passed as `data:` URLs without a `mimeType` use the URL's media type instead of `image/png`.
  - Capability detection: only Gemini (not every Vertex-hosted model) is document-capable; `gpt-oss` is text-only; `qwen*-vl` / `glm-*v` vision variants accept images.

## 0.3.0

### Minor Changes

- [`612b968`](https://github.com/AshikNesin/groot/commit/612b9688bee6548518c8df1b6c990bca87df45a0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Upgrade pi-ai with Cloudflare AI Gateway provider support.

## 0.2.0

### Minor Changes

- [`8621fea`](https://github.com/AshikNesin/groot/commit/8621feac29186b5c829320b51c35707d4004b5af) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(ai): add maxReasoningEffort() — resolve a model's highest supported reasoning effort

  New export in `capabilities.ts` alongside `getModelCapabilities`. Maps a
  gateway model id to the highest `reasoning_effort` value it accepts (or
  `undefined` when the model has no effort control), sourced from ClinePass's
  model catalog (the `reasoningOptions` effort values embedded in the cline CLI):

  - kimi-k3 → `"max"` (catalog: low/high/max — most callers hardcode "high"
    and leave the top level unused)
  - glm-5.2 / deepseek-v4 / qwen3.8-max → `"xhigh"`
  - kimi-k2.6/k2.7-code, qwen3.7*, mimo*, minimax-m3 → `undefined` (param must
    be omitted — these models accept no effort control)
  - unknown models → `"high"` (safe default every OpenAI-compatible reasoning
    API accepts)

  Also exports the `ReasoningEffort` union (pi-ai's ThinkingLevel + `"max"`)
  for typing the parameter at call sites.
