---
"groot": patch
"@groot/ai": patch
---

A PDF for a GPT model is refused before it is sent instead of coming back as a bare 400: `getModelCapabilities` reports images only for GPT models, and `AIClient` sends a document over Chat Completions only to Gemini or where the app's `capabilityRules` allow it. The server tests also clear `TINY_AIGW_BASE_URL` and `TINY_AIGW_API_KEY`, so a gateway in the shell is never called.
