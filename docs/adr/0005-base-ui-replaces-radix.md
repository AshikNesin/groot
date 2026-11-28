# ADR 0005: Base UI replaces Radix as the one primitive layer

- Status: **accepted** (amends 0001 and 0003)
- Date: 2026-11-28

## Context

`@groot/ui` ran on Radix (through `radix-ui`) while the vendored Fluid
components in `packages/ui/vendor/fluid` ran on Base UI. Two layers meant two
composition models (`asChild` and `render`), two sets of state attributes
(`data-state` against `data-open`, `data-checked`, `data-active`), and two
focus and dismissal behaviors in one app. tiny-agents moved onto Base UI alone
first (its ADR 0044); this record brings the decision upstream.

## Decision

- **Base UI (`@base-ui/react`) is the one primitive layer.** Every primitive in
  `@groot/ui` and in `packages/ui/vendor/fluid` is built on it. `radix-ui` is
  no longer a dependency.
- **Composition uses `render`, not `asChild`.** `Button`, `Badge`,
  `BreadcrumbLink`, `Label` and every trigger take a `render` element or
  function. `scripts/codemods/as-child-to-render.ts` rewrites old call sites.
- **Primitives are imported only in `packages/ui`** (lint R10). Pages import
  `@groot/ui`, which now also ships `switch`, `collapsible`, `toggle-group`,
  `search-select`, `item` and `context-menu`. `@shadcn/react` stays allowed
  anywhere.
- **Styles key off Base UI attributes**: `data-open`, `data-closed`,
  `data-checked`, `data-active` (tabs), `data-popup-open` (triggers),
  `--transform-origin`, `--anchor-width` and `--available-height`.

## Consequences

- `@groot/ui` takes a major version: `asChild` is gone, `TooltipProvider`
  takes `delay` instead of `delayDuration`, and a menu `onSelect` is mapped
  onto Base UI's `onClick`.
- Child projects run the codemod over their app code after syncing, and
  replace any `data-[state=…]` or `--radix-*` selectors of their own.
- A single toggle group keeps radio semantics (`radiogroup`, `radio`,
  `aria-checked`) so keyboard and screen reader behavior is unchanged.
- Popups open asynchronously, so tests find them with `findBy*`.
- jsdom has no `Element.getAnimations`; `tests/client/setup.ts` stubs it and
  sets `BASE_UI_ANIMATIONS_DISABLED`.
