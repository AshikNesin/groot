---
"groot": minor
"@groot/ui": minor
"@groot/shell": minor
"@groot/jobs": patch
---

UI improvements from tiny-agents:

- Browser Back closes an open dialog or command menu instead of leaving the page (`useBackToClose` in `@groot/ui/use-back-to-close`; `Dialog` takes `closeOnBack={false}` to opt out).
- `ErrorState` takes `onRetry` for a Retry button; the Storage page shows "Couldn't load files" with Retry instead of an empty folder when the listing fails.
- `DialogFooter` takes `start` for secondary actions on its left edge; the job dialogs keep Cancel and Save pinned in the footer while their body scrolls.
- The command menu leads with "Best matches" (labels that start with the query) while typing.
- Focus rings are solid (`ring-2 ring-ring`) so they meet 3:1 contrast, and `Loading…` has one spelling; `pnpm check:tokens` enforces both.
- Dropdown menus are as wide as their items, not their trigger.
- Concurrent `checkAuth()` calls share one `/auth/me` request.
