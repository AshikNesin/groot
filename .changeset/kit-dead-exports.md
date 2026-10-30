---
"@groot/ui": major
"@groot/shell": major
---

Dead exports trimmed from the kit surface.

- **`titleClass` is no longer exported** from `@groot/ui/typography` (or the `@groot/ui` barrel). It was the `Text` `title` variant's class list with the export left over; use `<Text variant="title">` — identical classes.
- **The deprecated `CommandPalette` wrapper is removed** from `@groot/shell/components/CommandPalette`; render `CommandPaletteTrigger` and `CommandPaletteDialog` directly.
- **`CommandPaletteTrigger` drops the `iconOnly` prop** and always renders the icon button — the labeled, input-styled variant had no callers left.
