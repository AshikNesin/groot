# @groot/ai

## 2.1.1

### Patch Changes

- [#259](https://github.com/AshikNesin/groot/pull/259) [`8235a11`](https://github.com/AshikNesin/groot/commit/8235a11e7b11d0cafb8a3d969f18a230b6c9a1f7) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/core/utils/encoding.utils` exports `sha256(value)`, the SHA-256 of a string's UTF-8 bytes, and `@groot/core/errors` exports `errorMessage(error)`, which reads an `Error`'s message or any other thrown value as text. Core and jobs now call these instead of their own copies. In `@groot/ai`, the list of providers that refuse unknown fields and the Anthropic and Workers AI catalogs each have one definition, where discovery and the request path used to keep their own. No behaviour changes.

## 2.1.0

### Minor Changes

- [#245](https://github.com/AshikNesin/groot/pull/245) [`640ee53`](https://github.com/AshikNesin/groot/commit/640ee53730b39e80829165dbf337be1521341138) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `withFallback(models, ask)` in `@groot/ai` asks a list of models in order until one answers: the next is asked when a provider is out of credits, refuses the key, is rate limited, is down or cannot be reached. It returns the output, the model that gave it and the failures before it, or throws `ModelsFailedError` with each model's reason. `describeFailure` and `needsOwner` classify a single failure. A file a model cannot read now throws `UnreadableInputError`.

### Patch Changes

- [#247](https://github.com/AshikNesin/groot/pull/247) [`454c4af`](https://github.com/AshikNesin/groot/commit/454c4afa256f8e04b553f800b76cc70a2680ac74) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `getModelCapabilities` no longer calls every DeepSeek, GLM, Qwen, MiniMax and MiMo model text only. DeepSeek V4.1, GLM 5.3 Flash, MiniMax M3, MiMo 2.5 and 2.6 and the newer Qwen models read images, so an image for one of them is sent instead of refused. A test compares the rules with pi-ai's catalogs.

- [#248](https://github.com/AshikNesin/groot/pull/248) [`37e4da7`](https://github.com/AshikNesin/groot/commit/37e4da7231446985a936725df995d74f54b43525) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The rules `@groot/ai` keeps by model name are checked against pi-ai's catalogs. Kimi K2 before K2.5, `o3-mini`, `gpt-4`, `gpt-3.5` and `gpt-audio` are text only. `clampReasoningEffort` sends only a level the model lists: Kimi K3, DeepSeek V4.1 and GLM 5.3 take `low`, `high` and `max`, so `medium` becomes `low` and `xhigh` becomes `high`. MiniMax M3.1 and Qwen 4 have effort levels.

- [#251](https://github.com/AshikNesin/groot/pull/251) [`5011456`](https://github.com/AshikNesin/groot/commit/50114563d599333fdf60606195d5db7a51b2bb74) Thanks [@AshikNesin](https://github.com/AshikNesin)! - An `xhigh` or `max` reasoning effort now reaches the provider. pi-ai lowered both to `high` for a model it has no levels for, whatever `clampReasoningEffort` allowed. Kimi K3, DeepSeek V4.1, GLM 5.3 and MiniMax M3.1 take `max`; Qwen 3.8 and Qwen 4 take `xhigh`. DeepSeek V4 and GLM 5.2 take `xhigh` through ClinePass only, and Qwen 3.8 27B stops at `high`, because hosts disagree on the levels above it. The kit export check no longer fails now and then with `spawnSync tar EPIPE`.

## 2.0.0

### Major Changes

- [#195](https://github.com/AshikNesin/groot/pull/195) [`f813025`](https://github.com/AshikNesin/groot/commit/f813025cc74b5bd3d2fe9ed78f0c37fbaf1e90fb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/ai` takes over tiny-agents' provider layer, and `AIClient` is rebuilt on it. New: provider accounts and model rows (`buildProviders`, `createModelCatalog` with roles the app declares, extra provider kinds), a `tiny-ai-gateway` kind that sends `X-App-Name`, model discovery and endpoint detection at `@groot/ai/discovery`, and test calls. PDFs now reach Claude as `document` blocks on every route, `generateObject` forces the tool where the model allows it and reads JSON written as text, and a file the model cannot read is refused before sending.
  
  **Breaking:** `new AI({ provider, model, apiKey, baseUrl, headers })` becomes `new AI({ account, model, appName })`. Build the account with `gatewayAccount(env)` or `providerAccount({ kind, baseUrl, apiKey: () => key })`; no key is read from `process.env` any more. `resolveModel`, `@groot/ai/model`, `AnyModel` and the `provider`, `reasoning` and `input` options are gone (pass `model: { upstreamId, reasoning, imageInput }`), `raw()` returns `{ models, model, validateToolCall }`, and `registerFauxProvider` is replaced by `createFauxAI`. pi-ai is pinned to 1.6.0. `@groot/core`'s env gains the optional `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`.

### Minor Changes

- [#238](https://github.com/AshikNesin/groot/pull/238) [`44ee741`](https://github.com/AshikNesin/groot/commit/44ee7414614a9a301840ce5ee5deafc569fb12f9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - An app can use the tiny-ai-gateway on its tailnet with no configuration. `gatewayAccountOrTailnet(env, { appName, get })` from the new Node-only `@groot/ai/node` uses the gateway env names, else the keyless one it finds; `findTailnetGateway` is the search alone. `gatewayAccount` takes an `appName` that is sent as `X-App-Name` on every call of the account.

### Patch Changes

- [#199](https://github.com/AshikNesin/groot/pull/199) [`5ca3a4a`](https://github.com/AshikNesin/groot/commit/5ca3a4a9dbb060bd18b3fcc60efa71eefedb9c6c) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A GPT model that tiny-ai-gateway lists under another provider's name (`reseller/gpt-5.4-mini`) is sent `max_completion_tokens`. It was sent `max_tokens`, which OpenAI answers with a 400.

- [#197](https://github.com/AshikNesin/groot/pull/197) [`cd8c9c3`](https://github.com/AshikNesin/groot/commit/cd8c9c35d6a91434a8070de60deb171babf4f82a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `generateObject` keeps the JSON parse error as the `cause` when a model answers in text that is not JSON.

- [#198](https://github.com/AshikNesin/groot/pull/198) [`8a7d35e`](https://github.com/AshikNesin/groot/commit/8a7d35e36494dbe5e9f014a16e84f408c76567d0) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/ai` is marked free of side effects, so an app that never uses `AIClient` or embeddings no longer bundles the OpenAI SDK (1.1 MB in tiny-agents' server).

- [#196](https://github.com/AshikNesin/groot/pull/196) [`66553c2`](https://github.com/AshikNesin/groot/commit/66553c2722042f22a6fbc4316daaf66082e1ccc9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A PDF for a GPT model is refused before it is sent instead of coming back as a bare 400: `getModelCapabilities` reports images only for GPT models, and `AIClient` sends a document over Chat Completions only to Gemini or where the app's `capabilityRules` allow it. The server tests also clear `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`, so a gateway in the shell is never called.

## 1.2.0

### Minor Changes

- [`f750092`](https://github.com/AshikNesin/groot/commit/f750092f9fca3b34012ff545870914183e9ef2c5) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Migrate to `@earendil-works/pi-ai` 1.5: `zodToTypeBox` is now `zodToSchema` and emits `@earendil-works/pi-schema` builders instead of TypeBox schemas (pi-ai 1.5 dropped its TypeBox compat re-exports; `Tool.parameters` now accepts pi-schema builders, TypeBox schemas, or any JSON Schema object). `Type`, `Static`, and `TSchema` re-exports from `@groot/ai` are replaced by `Schema` and `Static` from `@earendil-works/pi-schema`.

### Patch Changes

- [#178](https://github.com/AshikNesin/groot/pull/178) [`cb37122`](https://github.com/AshikNesin/groot/commit/cb37122eed238dbd14f60ffb1cc4214f2bf8fa68) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `embed()` sends its requests where the rest of the client's traffic goes. It
  always called `api.openai.com` and sent the config's `apiKey` there, whatever
  `provider` and `baseUrl` said, so with the documented Cloudflare AI Gateway
  setup calling `embed()` handed the gateway token to OpenAI. It now uses the
  configured `baseUrl` and `headers`.

## 1.1.0

### Minor Changes

- [#165](https://github.com/AshikNesin/groot/pull/165) [`54114be`](https://github.com/AshikNesin/groot/commit/54114befbea0c34234811b3a4e66d75d0ad17e93) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `AIConfig.model` also takes an already-resolved pi-ai model, used as-is, so a model built elsewhere, or pi-ai's faux model in tests, plugs into `AIClient`. `resolveModel()` returns it unchanged (or a copy with a new id for `withModel()`). The new `@groot/ai/testing` entrypoint re-exports pi-ai's faux provider (`registerFauxProvider`, `fauxAssistantMessage`, `fauxText`, `fauxThinking`, `fauxToolCall`) for scripted, network-free tests.
  
  When `reasoning` is set, the client now caps it with the effort rules: a model pi-ai has no thinking-level map for (custom endpoints) gets the level capped at `maxReasoningEffort(model.id)`, and no reasoning parameter at all when the model takes no effort control. Catalog models with a map are left to pi-ai's own clamp. `clampReasoningEffort(modelId, level)` exposes the rule.

## 1.0.1

### Patch Changes

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): upgrade dependencies to the versions tiny-agents runs
  
  Every dependency groot shares with tiny-agents now matches its version, so a
  sync no longer conflicts on version ranges.
  
  - **Majors.** Vite+ 1.4 with Vitest 5, Sentry 11 (`@sentry/node`,
    `@sentry/cloudflare` and the build plugins), SimpleWebAuthn 14,
    better-sqlite3 13, jsdom 30, `@testing-library/jest-dom` 7,
    `@hookform/resolvers` 6, `@types/node` 26, changesets 3 (with
    `@changesets/changelog-github` 1) and `openai` 7.
  - **Minors and patches.** React 19.3, radix-ui 1.8, lucide-react 1.61, zod 4.6,
    TanStack Query 5.104, the CodeMirror pins, pi-ai 1.4 and the rest.
  - **Call sites.** Sentry 11 dropped `sendDefaultPii`; its `dataCollection`
    defaults already attach user info, cookies and headers, so both entries just
    drop the option. SimpleWebAuthn 14 renamed `AuthenticatorTransportFuture` to
    `AuthenticatorTransport`.
  - **Changesets 3** skips private packages unless asked, so
    `.changeset/config.json` sets `privatePackages: { version: true, tag: false }`
    to keep versioning the private kit packages (tags still come from the
    release workflow).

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
