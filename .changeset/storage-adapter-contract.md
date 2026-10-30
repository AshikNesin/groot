---
"@groot/core": major
"@groot/shell": patch
---

One contract for every storage adapter. The semantics (keys, `put`/`head` agreement, missing keys, `list` order, `limit` and `cursor`, `copy`, content types) are written down in `@groot/core/storage/adapter`, and one contract suite runs against the memory, local and R2 adapters.

- **Breaking:** `StorageAdapter.delete(keys)` resolves to `void` instead of a count. The R2 adapter no longer heads every key before deleting it. Custom adapters: return nothing from `delete`.
- **Breaking:** `storageService.deleteFiles()` resolves to `void`, and `DELETE /api/v1/storage/files` answers `204` with no body instead of `{ deletedCount }`. `deleteFolder()` and `DELETE /folders/:folderPath` still return `{ deletedCount }`, the number of objects listed under the prefix.
- **Breaking:** the `groupByDelimiter` helper in `@groot/core/storage/adapter` is replaced by `listKeys(keys, options)`, which also applies `limit` and `cursor`. The memory and local adapters now page like R2 (at most `limit` entries, default and maximum 1000, with a `cursor` when more exist).
- Fixed: R2 listings carried no content type (the adapter now asks for `httpMetadata`); the local adapter's `head`/`get` now reject a key that escapes the root instead of returning `null`; the local adapter's `put` reports the extension-derived content type it will serve; `memoryStorage().get()` returns a copy of the bytes.
