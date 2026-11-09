---
"@groot/ai": minor
---

Migrate to `@earendil-works/pi-ai` 1.5: `zodToTypeBox` is now `zodToSchema` and emits `@earendil-works/pi-schema` builders instead of TypeBox schemas (pi-ai 1.5 dropped its TypeBox compat re-exports; `Tool.parameters` now accepts pi-schema builders, TypeBox schemas, or any JSON Schema object). `Type`, `Static`, and `TSchema` re-exports from `@groot/ai` are replaced by `Schema` and `Static` from `@earendil-works/pi-schema`.
