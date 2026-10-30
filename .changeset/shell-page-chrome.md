---
"@groot/shell": major
---

Page chrome and app settings lose their extra modules.

- **`PageHeader` is folded into `PageLayout`.** `@groot/shell/components/layout/PageHeader` and the `@groot/shell/components/layout/index` barrel are removed; import `PageLayout` and `PageContainer` from their own files (`@groot/shell/components/layout/PageLayout`). `PageLayout` keeps `title`, `description`, `actions`, `breadcrumb`, `titleAdornment`, `maxWidth` and `className` — everything `PageHeader` rendered.
- **`@groot/shell/services/settings` is removed** (`settingsService`, `AppSettingMetadata`, `UpsertSettingData`). Its three `apiClient` calls are inlined into `useAppSettings`; the `AppSetting` type moved to `@groot/shell/hooks/useAppSettings`.
