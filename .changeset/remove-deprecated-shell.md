---
"groot": minor
"@groot/shell": major
---

**Breaking:** the names deprecated in shell 3.0 are gone. Replace each:

- `useToastMutation(fn, { success, error, onSuccess })` (`@groot/shell/hooks/useToastMutation`): `useAction(fn, { success, errorTitle, fallback, onSuccess, invalidate })` from `@groot/shell/lib/feedback`. Its `run()` never rejects; check the `ok` of the result.
- `useAppSettings()` (`@groot/shell/hooks/useAppSettings`): `useAppSettingsData()` from `@groot/shell/hooks/useAppSettingsData` for the settings, and `useSettingDraft(setting)` from `@groot/shell/hooks/useSettingDraft` for an editor.
- `useStorageActions()` (`@groot/shell/pages/storage/hooks/useStorageActions`): `useStorageBrowser()` from `@groot/shell/pages/storage/hooks/useStorageBrowser`.
- `handleDownload(filePath, name)` (same module): `actions.download(file)` of `useStorageBrowser()`. Alone, `downloadFile(filePath, name)` from `@groot/shell/pages/storage/hooks/useStorage`, which rejects instead of toasting.
- `handleView(filePath)` (same module): `actions.view(file)` of `useStorageBrowser()`. Alone, `viewFile(filePath)` from `@groot/shell/pages/storage/hooks/useStorage`, which rejects instead of toasting.
- `ThemeMenu` (`@groot/shell/components/Layout`): the theme picker is in Settings › Appearance and in ⌘K. For a menu of your own, use `useTheme()` and `THEME_OPTIONS` from `@groot/shell/lib/theme`.

Import the type `AppSetting` from `@groot/shell/hooks/useAppSettingsData`. The old path still works, and is deprecated.
