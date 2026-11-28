---
"groot": minor
"@groot/ui": major
"@groot/jobs": patch
"@groot/shell": patch
---

feat(ui)!: move every UI primitive onto Base UI and drop Radix

`@groot/ui` and the vendored Fluid components now run on `@base-ui/react`
(ADR 0005). Composition uses `render` instead of `asChild`; run
`pnpm exec tsx scripts/codemods/as-child-to-render.ts --tags=DialogTrigger,Button,…`
over app code after syncing. `TooltipProvider` takes `delay` instead of
`delayDuration`, and styles key off Base UI's `data-open`, `data-checked`,
`data-active` and `--anchor-width` instead of `data-state` and `--radix-*`.
`@groot/ui` adds `switch`, `collapsible`, `toggle-group`, `search-select`,
`item` and `context-menu`. Lint R10 keeps primitive imports inside
`packages/ui`. `FormField` types its child input instead of casting to `any`,
and hotkeys see the real target inside shadow DOM.
