---
"@groot/ui": minor
"@groot/shell": minor
---

feat(ui): one hotkeys module, `@groot/ui/hotkeys`, with one precedence

- **`@groot/ui/hotkeys`** holds the shortcut grammar (`parseShortcut`,
  `matchesShortcut`, `hasModifier`, `formatShortcut`, `isMacPlatform`,
  `useIsMac`), one `isEditable`, `isDialogOpen` and
  `useHotkey(combo, handler, { scope?, inFields?, open?, within?, enabled? })`.
  All hotkeys share one window listener, and a press runs one handler: a
  `"dialog"` hotkey whose dialog is open answers first (so ⌘K closes the
  palette); while any dialog is open nothing else answers; otherwise a
  `"dialog"` hotkey beats a `"global"` one and the most recently bound wins.
  `@groot/ui/command-menu` re-exports the grammar, so its imports keep
  working, and `CommandMenuDialog` binds its combo through `useHotkey`.
- **`@groot/shell`: nav shortcuts stand down behind dialogs.** A
  `NavDestination.shortcut` is a global hotkey: `mod+,` no longer navigates
  behind the open ⌘K palette or any other open dialog, and a nav shortcut on
  the palette's own combo no longer fires alongside it. The settings search's
  `/` uses the same module.
- **`@groot/shell`: `isNavActive(pathname, to)`** (`@groot/shell/lib/shell-config`)
  is the one "is this nav destination active" check; the sidebar and
  `Layout`'s full-page test use it.
- **`@groot/shell`: `ThemeMenu`** (`@groot/shell/components/Layout`) is
  deprecated: nothing renders it (Theme lives in Settings › Appearance and the
  ⌘K Theme group). It is removed in the next major.
