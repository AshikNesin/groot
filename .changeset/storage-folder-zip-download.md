---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

feat(core, shell): download a storage folder as a streamed ZIP

`GET /api/v1/storage/folders/download?folderPath=docs/` returns the folder
(sub-folders and empty folders included) as a ZIP, or the whole bucket when
`folderPath` is omitted. The archive is streamed: each file is opened when the
archive reaches it and copied through chunk by chunk, so memory holds one
chunk, not the folder, on Node and Workers alike. Entries are stored, not
deflated (no CPU cost), so `Content-Length` is exact and browsers show
progress. Classic ZIP limits apply: 65,535 entries and 4 GiB (`413` past them).

`StorageAdapter` gains an optional `stream(key)`, implemented by all three
adapters; `openStream(adapter, key)` falls back to `get` for an adapter
without it, so custom adapters keep working unchanged. Folder rows in the
storage page gain a "Download" action that lets the browser stream the ZIP
straight to disk. `buildUrl` is now exported from `@groot/shell/lib/api`.
