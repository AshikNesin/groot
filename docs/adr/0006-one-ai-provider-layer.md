# ADR 0006: One AI provider layer in @groot/ai

- Status: **accepted**
- Date: 2026-12-23

## Context

Three groot apps each called models their own way. `@groot/ai` had a simple
client that treated every custom endpoint as OpenAI-style and sent PDFs to
Claude as image blocks, which Anthropic refuses. tiny-agents had left the
package out of its sync and built a provider layer of its own, with accounts,
discovery and roles. A third app had its own gateway client, with the PDF fix.
Each fix reached one app.

## Decision

- **One package.** tiny-agents' layer moves into `@groot/ai`, and `AIClient` is
  rebuilt on it. A second package would wrap pi-ai twice and drift again.
- **The provider account is the shared idea.** An app with one gateway builds
  one account from env; an app whose owner manages many loads them from its
  database. Everything below that point is the same code. `ProviderAccount`,
  `ModelRow` and `ModelConfig` keep the shapes tiny-agents stores.
- **The app keeps what is its own.** Roles and extra provider kinds are input.
  Keys stay with the app: the package asks for one per request, and neither
  stores nor logs it, nor reads `process.env`.
- **PDFs are rewritten in the provider layer**, just before a request to any
  `anthropic-messages` route is sent, so no caller can miss it.
- **pi-ai is pinned to an exact version** and moves with tiny-agents' agent
  runtime, which must run the same one.
- **Discovery has its own import path** (`@groot/ai/discovery`). It holds the
  model catalogs of a dozen providers, which a small app should not bundle.

## Consequences

- `@groot/ai` takes a major version with no compatibility layer; the old
  constructor had one user.
- A provider fix made in an app comes back with `pnpm groot:upstream`.
- pi-ai could stop calling the hook the PDF rewrite uses, so tests check the
  body that is sent. Drop the rewrite once pi-ai has document content.
- The owner-facing models page, provider tables and key storage stay in
  tiny-agents until a second app needs them.
