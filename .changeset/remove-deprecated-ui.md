---
"groot": minor
"@groot/ui": major
---

**Breaking:** `@groot/ui/command`, deprecated in ui 1.3, is gone, and its ten names also leave the root `@groot/ui`. They are replaced by the command menu, from `@groot/ui/command-menu`, which takes its rows as data:

- `Command`: `CommandMenu`, with the rows in `items`.
- `CommandDialog`: `CommandMenuDialog` around a `CommandMenu`.
- `CommandInput`: `CommandMenuInput`.
- `CommandList`: `CommandMenuList`.
- `CommandEmpty`: `CommandMenuEmpty`.
- `CommandGroup`: the `group` of an item.
- `CommandItem`: an entry of `items`, with `onSelect`. For a row of your own, `CommandMenuItem` in the list's `renderItem`.
- `CommandShortcut`: the `shortcut` of an item, such as `"mod+p"`.
- `CommandSeparator`: nothing. Groups are set apart by their headings.
- `CommandFooter`: `CommandMenuFooter`.

A searchable picker in a form is `SearchSelect` from `@groot/ui/search-select`, which looks and works as before.
