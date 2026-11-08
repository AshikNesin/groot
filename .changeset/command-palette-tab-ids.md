---
"@groot/shell": patch
"@groot/ui": minor
---

fix(shell): a ⌘K tab lists its own group, even when another shares its heading

- **`@groot/shell`:** the palette's group tabs filtered rows by heading, so
  two `CommandGroupEntry`s with the same `heading` but different `id`s showed
  each other's rows under both tabs. Tabs now filter by the group's id
  (`id`, or `heading` when there is none).
- **`@groot/ui`: `@groot/ui/command` is deprecated.** Its cmdk-based
  `Command`, `CommandDialog`, `CommandInput`, `CommandList`, `CommandEmpty`,
  `CommandGroup`, `CommandSeparator`, `CommandItem`, `CommandFooter` and
  `CommandShortcut` are replaced by the command menu
  (`@groot/ui/command-menu`), which the shell's palette uses, and are removed
  in the next major.
