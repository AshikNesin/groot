---
"@groot/shell": major
---

Shell navigation is described once, in `ShellConfig`. `ShellConfig.nav` (`{ label, icon?, to, primary? }[]`) drives the sidebar (`primary` entries), the account menu (the rest) and the ⌘K palette; the `brand` defaults (Groot, `LayoutDashboard`, `/`) and the theme options live in one place each.

- **Built-ins can't be dropped.** The account menu always has the theme submenu and Log out; ⌘K always ends with Theme and Account (Log out) groups. Log out is one action everywhere: end the session, toast "Signed out", go to `/login` (the palette used to skip the toast).
- **`Layout`** keeps `header`, `commandGroups`, `padded`, `mainClassName` and `className`. `commandGroups` now **adds** groups between the nav-derived Navigation group and the built-ins instead of replacing the defaults, so drop your own Navigation, Theme and Log out entries. Removed props: `navItems`, `brand`, `userMenuItems` (move entries to `ShellConfig.nav` / `ShellConfig.brand`).
- **Removed types**: `UserMenuItem` and the `NavItem` re-export (`@groot/shell/components/Layout`); `NavItem`, `NavIcon` and `SidebarBrand` (`@groot/shell/components/SidebarNav`). Use `NavDestination` and `ShellBrand` from `@groot/shell/lib/shell-config`. `SidebarNav` takes `items: NavDestination[]` and a required `brand`; string icon keys (`"check-square"`) are gone, pass the Lucide component.
- **`useShellConfig()`** returns the config with defaults filled in: `brand` is always complete and `nav` is always an array.
- **The palette** no longer has the "Dashboard → /" entry; `CommandPaletteDialog`'s `groups` are extra groups, as above.
- New: `THEME_OPTIONS` (`@groot/shell/lib/theme`) and `useSignOut()` (`@groot/shell/hooks/useSignOut`).
