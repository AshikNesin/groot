---
"groot": minor
"@groot/core": patch
"@groot/shell": minor
"@groot/ui": minor
"@groot/jobs": patch
---

feat(kit): upstream the kit fixes and features made first in tiny-agents

- **`@groot/ui`: Fluid motion in the primitives.** New `@groot/ui/motion`
  entry (`spring` tiers, `useModalPresence`, `FluidHighlight`). `Dialog` and
  `AlertDialog` spring in and stay mounted through their exit; `DialogContent`
  gains `size` (`sm` 400px default, `md`, `lg`, `xl`) and `position`
  (`center` / `top`). `TabsList` slides its selected pill (or `line`
  underline) and shows a hover pill; `Tooltip` is an inverted chip that springs
  in and fades out, with a 200ms provider delay; `Select`, `DropdownMenu` and
  `Command` share one gliding row highlight; `CommandDialog` opens top-anchored
  at `lg`, and `Command` gains a `CommandFooter` of keyboard hints. Existing
  props are unchanged. Client tests should set
  `MotionGlobalConfig.skipAnimations = true` (see `tests/client/setup.ts`).
- **`@groot/ui`: `Breadcrumbs`.** `<Breadcrumbs page={job.name}><Link to="/jobs">Jobs</Link></Breadcrumbs>`
  places the list items and separators, so a separator can't land inside an
  item. Storage (`@groot/shell`) and JobDetail (`@groot/jobs`) use it.
- **`@groot/shell`: login returns to the page that asked for it.**
  `ProtectedRoute` passes the location to `/login`, and a successful password
  or passkey sign-in goes back there (in-app paths only) instead of `/`.
- **`@groot/shell`: Inter is no longer imported by `index.css`.** Tailwind
  inlined that `@import` before Vite saw it, so the font files were never
  emitted and production served `index.html` in their place. Import it from
  your client entry instead: `import "@fontsource-variable/inter";` before
  `import "@groot/shell/index.css";`.
- **`@groot/shell`: fixes.** Auth pages use `min-h-dvh`; the dev demo
  credentials have a space after the label; the page scrollbar follows the
  theme; Storage's icon buttons have accessible names, its select column has a
  screen-reader header, folders show `-` for Modified instead of the epoch,
  folder names have readable contrast, and viewing a UTF-8 text file no longer
  shows mojibake. The row buttons' names include the file name, so an e2e
  locator like `getByRole("cell", { name })` needs `exact: true`. The passkey card title is a level-2 heading.
- **`@groot/jobs`: accessible state filter.** The overflow state menu sits
  beside the tab list (a tablist may only hold tabs) and has a label.
- **`@groot/core`: fixes.** Storage downloads of `text/*` with no charset are
  served as `charset=utf-8`. Login re-hashes a password stored with an older
  PBKDF2 iteration count (`needsRehash`).
- **App: missing build files 404.** The Node SPA fallback answers a request for
  a missing asset (`/assets/*`, common static extensions) with a 404 instead of
  `index.html`, and the client reloads once when a lazy chunk fails to load
  after a deploy.
