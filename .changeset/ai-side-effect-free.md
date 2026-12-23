---
"groot": patch
"@groot/ai": patch
---

`@groot/ai` is marked free of side effects, so an app that never uses `AIClient` or embeddings no longer bundles the OpenAI SDK (1.1 MB in tiny-agents' server).
