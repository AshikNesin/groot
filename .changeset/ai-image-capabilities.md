---
"groot": patch
"@groot/ai": patch
---

`getModelCapabilities` no longer calls every DeepSeek, GLM, Qwen, MiniMax and MiMo model text only. DeepSeek V4.1, GLM 5.3 Flash, MiniMax M3, MiMo 2.5 and 2.6 and the newer Qwen models read images, so an image for one of them is sent instead of refused. A test compares the rules with pi-ai's catalogs.
