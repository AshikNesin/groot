---
"groot": patch
"@groot/ai": patch
---

A GPT model that tiny-ai-gateway lists under another provider's name (`reseller/gpt-5.4-mini`) is sent `max_completion_tokens`. It was sent `max_tokens`, which OpenAI answers with a 400.
