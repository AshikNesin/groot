---
"@groot/shell": minor
---

The settings page is now a full-page screen with a searchable section sidebar, modeled on ampcode.com/settings. Each section has its own URL: `/settings/account`, `/settings/appearance`, `/settings/security` and `/settings/configuration`. The bare `/settings` path and unknown sections redirect to Account. The sidebar search matches section names, keywords ("dark" finds Appearance) and individual settings. `/` focuses it, ↑/↓ move through the results, Enter opens one and Esc clears it.

New: an Account section (`AccountSettings`) that shows the signed-in user's name, email and ID. `ThemeSettings` is now a single "Theme" row with a segmented Light/Dark/System control. `Settings` takes an optional `sections` prop (`SettingsSection[]`; the default is `DEFAULT_SETTINGS_SECTIONS`) so an app can add or reorder sections.

`NavDestination` gains `fullPage`. On that path and below it, `Layout` renders no sidebar, mobile top bar or `<main>` padding, and keeps the ⌘K palette.

To upgrade, mount Settings on a splat route and mark it full page, for example in `App.tsx`'s `PAGES`:

```tsx
{ label: "Settings", icon: SettingsIcon, to: "/settings", path: "/settings/*", fullPage: true, element: <Settings /> }
```

and route each page with `path={page.path ?? page.to}`. Without the splat route the section URLs fall through to the catch-all redirect.
