---
"@groot/shell": minor
"@groot/core": minor
---

fix(settings): adding an existing setting no longer wipes its value; drafts survive refetches

"Add setting" saved `{}` through the `PUT` upsert, so adding a key that
already existed replaced its value. The settings page also replaced unsaved
edits whenever a refetch brought a new server value, and switching settings
dropped a dirty draft without a word.

- `@groot/core`: `POST /api/v1/settings` (`{ key, value, metadata? }`)
  creates a setting and answers 409 for a key that exists; `PUT` keeps its
  upsert semantics for saving. It writes through the new `KvStore.add(key,
  value, ttlMs?)`, an insert-only write in one statement that resolves false
  when a live entry holds the key.
- `@groot/shell`: `useAppSettingsData()` is the data (settings, `get`, `save`,
  `create`, `remove`); `create` refuses a key the list holds without a
  request. `useSettingDraft(setting)` is one editor draft with `isDirty`,
  `serverChanged`, `discard()` and `parse()`: a refetch leaves a dirty draft
  alone, and `AppSettings` asks before leaving one. `useAppSettings()` keeps
  its shape on top of the two and is deprecated.
