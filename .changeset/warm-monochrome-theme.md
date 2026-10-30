---
"@groot/shell": minor
"@groot/ui": minor
"@groot/jobs": patch
---

New default look: a warm monochrome theme, ported from tiny-agents. Every app that syncs `packages/**` picks it up, so review your pages after syncing.

- **Theme tokens** (`@groot/shell` `index.css`): off-white / near-black surfaces with a faint warm cast, foreground-derived hairline borders, an achromatic primary, and a larger `--radius` (0.75rem). The sidebar tokens now hold real values (the sidebar uses them). Each theme sets `color-scheme`, the body uses `100dvh`, and scrollbars get a quiet thumb.
- **Primitives** (`@groot/ui`) are rounder and roomier: `Button` `rounded-xl` and one step taller per size (`default` h-9, `lg` h-10, `icon` size-9, `icon-lg` size-10), `Input`/`Select`/`InputGroup` h-10 `rounded-xl`, `Textarea` `rounded-xl`, `Tabs` h-9, `Card` `rounded-2xl`.
- **Dialog**: `DialogContent` is a flex column capped at the viewport (`max-h-[calc(100dvh-2rem)]`), `rounded-3xl` with `p-6`, over a `bg-black/40` backdrop without blur. `DialogFooter` drops its grey band and negative margins, so drop any compensating spacing. New `DialogBody` scrolls tall content between a pinned header and footer.
- **Contrast**: destructive text on `Badge` and `StatusBadge` mixes in the foreground so it reaches 4.5:1 on its red tint.
- `GrootUIProvider` takes a `toaster` prop (sonner `ToasterProps`, e.g. `position`).
- **Shell chrome**: `SidebarNav` uses the sidebar tokens, a hairline border, `h-9 rounded-xl` rows and no footer rule. The page background is `bg-background` instead of `bg-muted/40`, and the mobile top bar is opaque. `ThemeMenu` is exported from `@groot/shell/components/Layout`.
- `@groot/jobs`: the add / schedule / edit job dialogs scroll their forms in `DialogBody`.
