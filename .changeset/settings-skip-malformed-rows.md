---
"groot": minor
"@groot/core": minor
---

The settings API answers with only what `AppSetting` declares. This matters only
for a row that your code wrote to the `APP_SETTING` kv namespace without
`@groot/core/settings/app-settings.service`:

- A field that `AppSetting` does not declare is left out of the responses.
- A row that is not an object (a bare string, number or list), or whose
  `metadata` is not `{ description?: string, updatedAt: string }`, is left out of
  `GET /settings` and of the service's `getAll()`, which log an error with its
  key. `GET /settings/:key` answers `500` for it, and `get()` throws for a row
  that is not an object. Save the row again with `upsert()`. A row with no
  `metadata` is still listed.
