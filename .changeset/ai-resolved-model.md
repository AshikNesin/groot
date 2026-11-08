---
"@groot/ai": minor
---

`AIConfig.model` also takes an already-resolved pi-ai model, used as-is, so a model built elsewhere, or pi-ai's faux model in tests, plugs into `AIClient`. `resolveModel()` returns it unchanged (or a copy with a new id for `withModel()`). The new `@groot/ai/testing` entrypoint re-exports pi-ai's faux provider (`registerFauxProvider`, `fauxAssistantMessage`, `fauxText`, `fauxThinking`, `fauxToolCall`) for scripted, network-free tests.

When `reasoning` is set, the client now caps it with the effort rules: a model pi-ai has no thinking-level map for (custom endpoints) gets the level capped at `maxReasoningEffort(model.id)`, and no reasoning parameter at all when the model takes no effort control. Catalog models with a map are left to pi-ai's own clamp. `clampReasoningEffort(modelId, level)` exposes the rule.
