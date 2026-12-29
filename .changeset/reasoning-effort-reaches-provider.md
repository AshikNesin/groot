---
"groot": patch
"@groot/ai": patch
---

An `xhigh` or `max` reasoning effort now reaches the provider. pi-ai lowered both to `high` for a model it has no levels for, whatever `clampReasoningEffort` allowed. Kimi K3, DeepSeek V4.1, GLM 5.3 and MiniMax M3.1 take `max`; Qwen 3.8 and Qwen 4 take `xhigh`. DeepSeek V4 and GLM 5.2 take `xhigh` through ClinePass only, and Qwen 3.8 27B stops at `high`, because hosts disagree on the levels above it. The kit export check no longer fails now and then with `spawnSync tar EPIPE`.
