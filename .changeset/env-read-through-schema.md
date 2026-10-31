---
"@groot/core": major
---

The env schema holds only what is read through the validated `env`.

- **Breaking:** `OPENAI_API_KEY` and `SOURCE_COMMIT` are removed from `envSchema` and the `Env` type. Nothing read them through `env`: the OpenAI and pi-ai SDKs read provider keys from `process.env` themselves, and `SOURCE_COMMIT` is a build-time input of `scripts/build.mjs` and `vite.config.ts`. Migration: read `process.env.OPENAI_API_KEY` directly, or pass `apiKey` to the `@groot/ai` client.
- `config.sentry` gains `release` (from `SENTRY_RELEASE`). Groot's Node and Worker entries now start Sentry from `config.sentry` instead of raw `process.env` / bindings, so a `defineConfig({ sentry: { dsn } })` override applies to both.
- `CLOUDFLARE_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_GATEWAY_ID` and `DEFAULT_MODEL` stay in the schema for app code that configures `@groot/ai`; their doc comments say so.
- `docs/reference/config.md` states the rule: env is secrets and runtime facts, validated once; config is tunables with defaults set by `defaultConfig()` and overridden with `defineConfig()`.
