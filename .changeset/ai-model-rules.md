---
"groot": patch
"@groot/ai": patch
---

The rules `@groot/ai` keeps by model name are checked against pi-ai's catalogs. Kimi K2 before K2.5, `o3-mini`, `gpt-4`, `gpt-3.5` and `gpt-audio` are text only. `clampReasoningEffort` sends only a level the model lists: Kimi K3, DeepSeek V4.1 and GLM 5.3 take `low`, `high` and `max`, so `medium` becomes `low` and `xhigh` becomes `high`. MiniMax M3.1 and Qwen 4 have effort levels.
