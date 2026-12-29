---
"groot": minor
"@groot/ai": minor
---

`withFallback(models, ask)` in `@groot/ai` asks a list of models in order until one answers: the next is asked when a provider is out of credits, refuses the key, is rate limited, is down or cannot be reached. It returns the output, the model that gave it and the failures before it, or throws `ModelsFailedError` with each model's reason. `describeFailure` and `needsOwner` classify a single failure. A file a model cannot read now throws `UnreadableInputError`.
