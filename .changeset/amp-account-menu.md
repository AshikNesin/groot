---
"@groot/shell": minor
---

The sidebar account menu follows Amp's layout. **Log out** is the first row and is no longer red. Next comes a **Command palette** row (⌘K) that opens the palette, then the app's non-primary destinations, with Settings last, next to the trigger. The menu is wider (`w-64`) and can extend past the sidebar edge. Shortcuts show as plain muted glyphs at each row's trailing edge.

The Theme submenu is no longer in the account menu. Theme stays available in Settings › Appearance and ⌘K. `ThemeMenu` is still exported from `@groot/shell/components/Layout` for apps that render it themselves.

`NavDestination` gains `shortcut` (command-menu syntax, e.g. `"mod+,"`). `Layout` binds the combo globally to navigate to that destination and shows it in the account menu and ⌘K. To get ⌘, for Settings, add `shortcut: "mod+,"` to the Settings entry in `App.tsx`'s `PAGES`.
