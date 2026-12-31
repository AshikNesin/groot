# @groot/ui

## 3.0.1

### Patch Changes

- [#259](https://github.com/AshikNesin/groot/pull/259) [`8235a11`](https://github.com/AshikNesin/groot/commit/8235a11e7b11d0cafb8a3d969f18a230b6c9a1f7) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `@groot/core/utils/encoding.utils` exports `sha256(value)`, the SHA-256 of a string's UTF-8 bytes, and `@groot/core/errors` exports `errorMessage(error)`, which reads an `Error`'s message or any other thrown value as text. Core and jobs now call these instead of their own copies. In `@groot/ai`, the list of providers that refuse unknown fields and the Anthropic and Workers AI catalogs each have one definition, where discovery and the request path used to keep their own. No behaviour changes.

- [#252](https://github.com/AshikNesin/groot/pull/252) [`6ca4a5f`](https://github.com/AshikNesin/groot/commit/6ca4a5f65e22663111288d7a02cf185b3420a31d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - The screens say less. A success toast is shown only when the result is out of sight (a saved setting, a new job, a purge count): a todo, file, passkey or key that appears, changes or leaves is its own message, and signing in or out no longer toasts. Helper lines that repeated a title are gone, buttons and dialog titles use sentence case with one name per action (`Add todo`, `New folder`, `Add job`, `Sign in`), and error toasts name what failed instead of `Error`. Todos show `1 of 3 done` in place of three pills and a status badge on each row. In Storage a file's name opens it, sizes align right, and folders are no longer tinted. Job counts of zero are not colored. Settings → Account lists the name and email once. The login page drops its dot grid, button arrows and `Welcome back`, and its default panel copy states what the starter holds. Fixes the garbled API keys description in Settings → MCP.

## 3.0.0

### Major Changes

- [#215](https://github.com/AshikNesin/groot/pull/215) [`5b25511`](https://github.com/AshikNesin/groot/commit/5b255115dfbd48c1d7f307cc26092e9c97806e38) Thanks [@AshikNesin](https://github.com/AshikNesin)! - **Breaking:** `@groot/ui/command`, deprecated in ui 1.3, is gone, and its ten names also leave the root `@groot/ui`. They are replaced by the command menu, from `@groot/ui/command-menu`, which takes its rows as data:
  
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

### Minor Changes

- [#216](https://github.com/AshikNesin/groot/pull/216) [`39c9c1c`](https://github.com/AshikNesin/groot/commit/39c9c1c5f2a9a3ba5d8b2203eeb6eda4df95671a) Thanks [@AshikNesin](https://github.com/AshikNesin)! - A page cannot show a failed or loading request as an empty one. Load data with `usePageQuery` and show it with `<QueryView>`, both from `@groot/shell/lib/query-view`. The query has no `data` to read, and the view requires a loading state, a `subject` that a failure names and, for a list, an empty state. A failure shows the server's message, or the offline sentence, with a Retry button. A failed refetch keeps the data on screen under a line that says so. When the app answers `403`, `404` or `410`, the failure replaces the data. With `neverStale`, any failure does.
  
  The Retry button of `ErrorState` is now `RetryButton` (`@groot/ui/empty-state`): when `onRetry` returns a promise, it is busy until the promise settles, ignores a second click and keeps the keyboard focus.
  
  Pages that showed nothing, or the wrong thing, on a failed request now say so: Configuration settings ("No settings yet"), the job counts (a skeleton forever), the scheduled jobs (no panel), the queue filter (no button), the job-type picker (an empty menu) and the todo counts ("0 total"). `JobDetail` and the app-connection page report "not found" only when the server says so. A request made while the browser is offline fails at once instead of loading until it is back. The form that adds a passkey now shows while the passkey list loads.
  
  **Breaking: hooks return the query, not its data.**
  
  | Hook                                                        | Was                                                                         | Now                                                                                                                                                 |
  | ----------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `useAppSettingsData()`                                      | `settings: AppSetting[]`, `isLoading`, `isError`, `get`                     | `settings` is a `PageQuery`; the other three are gone. For `get(key)`, use `list.find((s) => s.key === key)` on the list that `QueryView` hands you |
  | `useStorageFiles(folder)`                                   | React Query result                                                          | `PageQuery`                                                                                                                                         |
  | `useStorageBrowser()`                                       | `files`, `isLoading`, `loadError`, `selection`, `actions.removeSelection()` | `listing` (a `PageQuery`), `selectionIn(files)`, `selectionIn(files).remove()`                                                                      |
  | `useJobs()`                                                 | `jobs: Job[]`, `total`, `loading`, `error`                                  | `jobs` is a `PageQuery` of `{ jobs, total }`                                                                                                        |
  | `useJobDetail()`                                            | `job`, `logs`, `loading`, `error`                                           | `PageQuery` of `{ job, logs }`                                                                                                                      |
  | `useJobStats()`, `useScheduledJobs()`, `useAvailableJobs()` | React Query result, or `string[]`                                           | `PageQuery`                                                                                                                                         |
  
  `JobsTable` no longer takes `loading`, `error` and `onErrorRetry`: render it inside a `QueryView`.
  
  Upgrade a child project:
  
  1. New lint rule R16: `pnpm check` fails on an import of `useQuery`, `useQueries`, `useInfiniteQuery`, their suspense variants or a query observer from `@tanstack/react-query`. Expect one finding for each file that loads data: groot had 9 files with 13 queries. For each one:
     - replace `useQuery` with `usePageQuery` and return its result from your hook as it is;
     - replace the `isLoading` / `isError` / `length === 0` branches with `<QueryView query={…} subject="todos" loading={…} empty={…}>{(data) => …}</QueryView>`, one prop for each branch;
     - move anything computed from `data` into the children function, or into a component it renders.
  2. `pnpm typecheck` then names each option `usePageQuery` refuses. For `enabled`, move the call into a component that is rendered once the query can run. Drop `initialData`, and any `placeholderData` other than `keepPreviousData`.
  3. Set `neverStale` on data a person grants something on, such as a consent or a permission.
  4. An infinite query has no wrapper yet. Import `useInfiniteQuery` in its own statement, under `// oxlint-disable-next-line no-restricted-imports -- <why>`, and render its failed state yourself.

- [#193](https://github.com/AshikNesin/groot/pull/193) [`7edf016`](https://github.com/AshikNesin/groot/commit/7edf016c4b2fce20c2166a67b7db04f6cf89aef9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - UI improvements from tiny-agents:
  
  - Browser Back closes an open dialog or command menu instead of leaving the page (`useBackToClose` in `@groot/ui/use-back-to-close`; `Dialog` takes `closeOnBack={false}` to opt out).
  - `ErrorState` takes `onRetry` for a Retry button; the Storage page shows "Couldn't load files" with Retry instead of an empty folder when the listing fails.
  - `DialogFooter` takes `start` for secondary actions on its left edge; the job dialogs keep Cancel and Save pinned in the footer while their body scrolls.
  - The command menu leads with "Best matches" (labels that start with the query) while typing.
  - Focus rings are solid (`ring-2 ring-ring`) so they meet 3:1 contrast, and `Loading…` has one spelling; `pnpm check:tokens` enforces both.
  - Dropdown menus are as wide as their items, not their trigger.
  - Concurrent `checkAuth()` calls share one `/auth/me` request.

### Patch Changes

- [#202](https://github.com/AshikNesin/groot/pull/202) [`2367dbb`](https://github.com/AshikNesin/groot/commit/2367dbb2975c05b298659efa2823c4faa8410194) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fixes found while syncing a child project.
  
  - `SearchSelect` takes an `id`, so a `<label htmlFor>` can name its trigger.
  - `check:action-pinning` also checks actions in a sub-path of their repo
    (`gradle/actions/setup-gradle@v4`), which it skipped.
  - The synced setup tests no longer call the jobs API, which not every child
    project mounts.
  - The comments on `CORS_ALLOWED_ORIGINS` and the docs on `logout()` match what
    the code does.

- [#208](https://github.com/AshikNesin/groot/pull/208) [`40af159`](https://github.com/AshikNesin/groot/commit/40af15969531f6e4797b84d1c54a6938282c0f41) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `pnpm check` fails on a promise nobody awaits, a Drizzle statement included.
  
  - `no-floating-promises` (with `checkThenables`) and `no-misused-promises` are
    on, through Vite+'s type-aware lint. `pnpm check` takes a few seconds longer.
  - Type-aware linting also turns on other rules as warnings, such as
    `await-thenable` and `no-array-delete`. A warning does not fail the gate.
  - `Form` shows a "Something went wrong" toast when `onSubmit` rejects. It used
    to do nothing. If your `onSubmit` already toasts its own failure, catch the
    rejection or use `useAction`. Otherwise the person sees two toasts.
  - `useUploadFiles`, `useDeleteFiles`, `useCreateFolder`, `useDeleteFolder` and
    `useRenameFile` stay pending, and `mutateAsync` settles, only once the listing
    has refetched.
  
  Child projects: `pnpm check` may report existing code. Await or return the
  promise. Use `void` only for a call that reports its own failure, such as
  `useAction`'s `run`, React Query's `refetch` or `navigate`.

- [#244](https://github.com/AshikNesin/groot/pull/244) [`2ba972a`](https://github.com/AshikNesin/groot/commit/2ba972a54707e66a8e34a5c185e26385789a6d35) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Upgrade Vite+ from 1.5.0 to 1.12.0 (Vite 8.4.5, Rolldown 1.5.1, Oxlint 1.99, Oxfmt 0.84, Vitest 5.1.2, tsrs 7.1). Type-aware lint now runs on tsrs, and `pnpm typecheck` uses `tsrs --fast` instead of `tsc`. Storage and query helpers await action results directly, and the fluid shape transition still forces a layout read before it animates.

## 2.0.1

### Patch Changes

- [#187](https://github.com/AshikNesin/groot/pull/187) [`73cbd66`](https://github.com/AshikNesin/groot/commit/73cbd6615058edb5877aa02a13cf0a902c8e5d39) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix: clear React Doctor findings that have a local fix
  
  The jobs table splits its empty, error, and loading states out of the list component. The shell account menu is its own component, and the code editor keeps one empty link-range list so its extension memo is stable. A command-menu row resolves its data outside the row component. Dialog, alert dialog, tabs, tooltip, the fluid highlight, and the command menu render Motion through `m` inside `LazyMotion`. Dialog tests name the dialog with `DialogTitle`.

- [#184](https://github.com/AshikNesin/groot/pull/184) [`4484f60`](https://github.com/AshikNesin/groot/commit/4484f60845e773665bdf9ee7a2c86b5ecdc5d005) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(ui): React Doctor findings in Switch and SearchSelect
  
  `Switch` stretches its thumb on hover and press with `scaleX`/`scaleY` from its
  top-left corner instead of animating `width` and `height`, so the browser does
  not re-lay it out every frame, and renders it with `m` inside `LazyMotion`.
  `SearchSelect` moves its grouping, its create row, and its option and action
  rows into a hook and small components. Props and markup are unchanged.

## 2.0.0

### Major Changes

- [`79ccaca`](https://github.com/AshikNesin/groot/commit/79ccaca0fc84d56eae4bdfd01e4a617ad99ec7e9) Thanks [@claude](https://github.com/claude)! - feat(ui)!: move every UI primitive onto Base UI and drop Radix
  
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

## 1.3.1

### Patch Changes

- [#178](https://github.com/AshikNesin/groot/pull/178) [`05e6aef`](https://github.com/AshikNesin/groot/commit/05e6aefa150ed6dba7beb5c4a77ad518089dd8d9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Smaller fixes, each with a test that failed before it.
  
  - **R2 `copy()` no longer reads the whole source object into memory.** It
    called `arrayBuffer()` before writing, which a large object cannot fit in a
    Workers isolate. It now hands `put` the source's stream, which R2 streams
    from object to object.
  - **Updating or deleting a todo answers `404` when the row is gone.** Each did
    an existence check and then the write; a todo deleted in between produced a
    `200` with no data. The write is the check now: an empty `RETURNING` is the
    `404`.
  - **A pending `confirm()` settles when `ConfirmProvider` unmounts.** Whoever
    awaited it was left waiting for ever, so the code after the `await`, its
    `finally` blocks included, never ran. It resolves `false`.
  - **The settings page keeps its prefix on a redirect.** For a section with an
    encoded slash (`/settings/a%2Fb`) the splat param decodes to two segments
    while the pathname has one, and the redirect went to `/account` instead of
    `/settings/account`. The pathname is now counted decoded. A pathname that is
    not valid percent-encoding is counted as it is.

## 1.3.0

### Minor Changes

- [#165](https://github.com/AshikNesin/groot/pull/165) [`d9fcc26`](https://github.com/AshikNesin/groot/commit/d9fcc26278342e6ae725c6cda497400782548715) Thanks [@AshikNesin](https://github.com/AshikNesin)! - fix(shell): a ⌘K tab lists its own group, even when another shares its heading
  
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

- [#165](https://github.com/AshikNesin/groot/pull/165) [`82718e6`](https://github.com/AshikNesin/groot/commit/82718e6c579bae0269f16d42f4e2a74c4ecdde3b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(ui): one hotkeys module, `@groot/ui/hotkeys`, with one precedence
  
  - **`@groot/ui/hotkeys`** holds the shortcut grammar (`parseShortcut`,
    `matchesShortcut`, `hasModifier`, `formatShortcut`, `isMacPlatform`,
    `useIsMac`), one `isEditable`, `isDialogOpen` and
    `useHotkey(combo, handler, { scope?, inFields?, open?, within?, enabled? })`.
    All hotkeys share one window listener, and a press runs one handler: a
    `"dialog"` hotkey whose dialog is open answers first (so ⌘K closes the
    palette); while any dialog is open nothing else answers; otherwise a
    `"dialog"` hotkey beats a `"global"` one and the most recently bound wins.
    `@groot/ui/command-menu` re-exports the grammar, so its imports keep
    working, and `CommandMenuDialog` binds its combo through `useHotkey`.
  - **`@groot/shell`: nav shortcuts stand down behind dialogs.** A
    `NavDestination.shortcut` is a global hotkey: `mod+,` no longer navigates
    behind the open ⌘K palette or any other open dialog, and a nav shortcut on
    the palette's own combo no longer fires alongside it. The settings search's
    `/` uses the same module.
  - **`@groot/shell`: `isNavActive(pathname, to)`** (`@groot/shell/lib/shell-config`)
    is the one "is this nav destination active" check; the sidebar and
    `Layout`'s full-page test use it.
  - **`@groot/shell`: `ThemeMenu`** (`@groot/shell/components/Layout`) is
    deprecated: nothing renders it (Theme lives in Settings › Appearance and the
    ⌘K Theme group). It is removed in the next major.

## 1.2.0

### Minor Changes

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat(kit): upstream the kit fixes and features made first in tiny-agents
  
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

### Patch Changes

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): take the latest compatible releases
  
  Vite+ 1.5 with Vitest 5.1, hono 4.13, jose 6.2.15, motion 14.10, Tailwind
  4.3.5, wrangler 4.158 and jsdom 31. `@earendil-works/pi-ai` stays at 1.4.0:
  1.5.0 drops `Type`, `TSchema` and `Static` from its `compat` entry, which
  `@groot/ai` imports.

- [#154](https://github.com/AshikNesin/groot/pull/154) [`4acfa49`](https://github.com/AshikNesin/groot/commit/4acfa49e504c19534ade389a857f843f3b8ea5c9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): upgrade dependencies to the versions tiny-agents runs
  
  Every dependency groot shares with tiny-agents now matches its version, so a
  sync no longer conflicts on version ranges.
  
  - **Majors.** Vite+ 1.4 with Vitest 5, Sentry 11 (`@sentry/node`,
    `@sentry/cloudflare` and the build plugins), SimpleWebAuthn 14,
    better-sqlite3 13, jsdom 30, `@testing-library/jest-dom` 7,
    `@hookform/resolvers` 6, `@types/node` 26, changesets 3 (with
    `@changesets/changelog-github` 1) and `openai` 7.
  - **Minors and patches.** React 19.3, radix-ui 1.8, lucide-react 1.61, zod 4.6,
    TanStack Query 5.104, the CodeMirror pins, pi-ai 1.4 and the rest.
  - **Call sites.** Sentry 11 dropped `sendDefaultPii`; its `dataCollection`
    defaults already attach user info, cookies and headers, so both entries just
    drop the option. SimpleWebAuthn 14 renamed `AuthenticatorTransportFuture` to
    `AuthenticatorTransport`.
  - **Changesets 3** skips private packages unless asked, so
    `.changeset/config.json` sets `privatePackages: { version: true, tag: false }`
    to keep versioning the private kit packages (tags still come from the
    release workflow).

- [#158](https://github.com/AshikNesin/groot/pull/158) [`b2ecb45`](https://github.com/AshikNesin/groot/commit/b2ecb452ac2ee6429a6d4c9b460a5df45b7b4a27) Thanks [@AshikNesin](https://github.com/AshikNesin)! - chore(deps): `@hookform/resolvers` 7
  
  7.0's breaking changes are all in the typebox resolver; `zodResolver`, the
  only one `@groot/ui/form` uses, is unchanged.

## 1.1.0

### Minor Changes

- [#147](https://github.com/AshikNesin/groot/pull/147) [`4a97dbe`](https://github.com/AshikNesin/groot/commit/4a97dbef479531c72e160a000c2af0a214225ccb) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Replace the ⌘K command palette UI with the Fluid Functionalism command menu.

  `@groot/ui/command-menu` is a new public subpath (`CommandMenu`,
  `CommandMenuDialog`, `CommandMenuInput`, `CommandMenuTabs`, `CommandMenuList`,
  `CommandMenuItem`, `CommandMenuFooter`, …) vendored from
  fluidfunctionalism.com (MIT) with its support code in `packages/ui/vendor/fluid`.
  It adds a `motion` dependency. `@groot/ui/command` (cmdk) is unchanged and
  still exported.

  `CommandPaletteDialog` now renders the new menu: a fluid hover highlight, group
  tabs, a key-hint footer that names what Enter does, and ⌘K / Ctrl+K bound by
  the dialog itself (the `Layout` listener is gone). `CommandItemEntry` gains
  optional `action`, `description`, `shortcut`, `keywords` and `suggested`
  fields; existing entries keep working unchanged. The shell stylesheet adds the
  Fluid surface, hover and shadow tokens, mapped onto the groot palette.

## 1.0.0

### Major Changes

- [`0eff25d`](https://github.com/AshikNesin/groot/commit/0eff25daff7315a63e28af7e419e13beac5e7ac9) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Dead exports trimmed from the kit surface.

  - **`titleClass` is no longer exported** from `@groot/ui/typography` (or the `@groot/ui` barrel). It was the `Text` `title` variant's class list with the export left over; use `<Text variant="title">` — identical classes.
  - **The deprecated `CommandPalette` wrapper is removed** from `@groot/shell/components/CommandPalette`; render `CommandPaletteTrigger` and `CommandPaletteDialog` directly.
  - **`CommandPaletteTrigger` drops the `iconOnly` prop** and always renders the icon button — the labeled, input-styled variant had no callers left.

### Minor Changes

- [`a7a0f17`](https://github.com/AshikNesin/groot/commit/a7a0f1739e0de3e8b4770f81033f69cc1ef51863) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `DialogContent` now dismisses on a click outside the dialog (overlay/pointer-down) by default, matching platform modal conventions — previously outside clicks were ignored everywhere except the command palette, which had to opt in explicitly.

  If a dialog holds input that is expensive to re-enter, opt out with `<DialogContent dismissOnOutsideClick={false}>`; the X button, Escape and `DialogClose` keep working either way.

### Patch Changes

- [`1a38cc2`](https://github.com/AshikNesin/groot/commit/1a38cc221122ba029a6820bcab9ea7f3ca9f402b) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Button: instant hover colors and a press scale

  The button animated every property (`transition-all`), so hover colors faded
  in, against the DLS rule of instant color hover. It now transitions only
  `transform`: pressing scales it to 0.97 over 150ms on a strong ease-out
  (replacing the 1px nudge); menu triggers (`aria-haspopup`) still don't move,
  and reduced motion turns the transition off.

## 0.8.0

### Minor Changes

- [#140](https://github.com/AshikNesin/groot/pull/140) [`68254db`](https://github.com/AshikNesin/groot/commit/68254db6c9f7f4378a93cb8f5c89746877295bb2) Thanks [@AshikNesin](https://github.com/AshikNesin)! - New default look: a warm monochrome theme, ported from tiny-agents, applied consistently across every primitive and page. Every app that syncs `packages/**` picks it up, so review your pages after syncing. The rules are in `docs/features/dls.md` ("Shape and size").

  - **Theme tokens** (`@groot/shell` `index.css`): off-white / near-black surfaces with a faint warm cast, foreground-derived hairline borders, an achromatic primary, and a larger `--radius` (0.75rem). In dark mode `--muted` and `--secondary` sit one step above `--card`, so hover and selected fills show on cards. The sidebar tokens now hold real values (the sidebar uses them). Each theme sets `color-scheme`, the body uses `100dvh`, and scrollbars get a quiet thumb. CodeMirror's background, gutter and active line follow the tokens.
  - **One control scale** (`@groot/ui`): `Button`, `Input`, `SelectTrigger`, `InputGroup` and `TabsList` share heights (`sm` h-7, default h-9, `lg` h-10) and are `rounded-xl` at every size. `Button` default is h-9, `lg` h-10, `icon` size-9, `icon-lg` size-10; `Input` and `InputGroup` are h-9. Outline buttons are transparent, so they take the surface they sit on.
  - **Surfaces**: `Card` `rounded-2xl`. `Dialog` and `AlertDialog` (and so `useConfirm`) are viewport-capped flex columns, `rounded-3xl` with `p-6`, over a `bg-black/40` backdrop without blur; their footers drop the grey band and negative margins, so drop any compensating spacing. New `DialogBody` scrolls tall content between a pinned header and footer. Dropdown menus and the select menu are `rounded-xl` with `rounded-lg`, roomier items; the command palette uses the dialog radius; tooltips `rounded-lg`; `Alert` `rounded-xl`; toasts `rounded-xl`.
  - **Toasts follow the theme**: `Toaster` reads the `dark` class on `<html>`, so rich-color toasts are no longer light on a dark page.
  - **Contrast**: destructive text on `Badge` and `StatusBadge` mixes in the foreground so it reaches 4.5:1 on its red tint.
  - `GrootUIProvider` takes a `toaster` prop (sonner `ToasterProps`, e.g. `position`).
  - **Shell chrome**: `SidebarNav` uses the sidebar tokens, a hairline border and `h-9 rounded-xl` rows; the collapsed rail now keeps search and the account menu. The page background is `bg-background` instead of `bg-muted/40`, and the mobile top bar is opaque. Settings search, list rows, the new-setting form and the JSON editor frame follow the control scale; the storage table frame matches `Card`. `ThemeMenu` is exported from `@groot/shell/components/Layout`.
  - **`@groot/jobs`**: page-header and job-detail actions use the default size; the filter toolbar (tabs, search, Queue, Date) is one height; the job type picker looks like a select; job dialogs scroll their forms in `DialogBody`; JSON, log and error blocks are `rounded-xl`.

## 0.7.3

### Patch Changes

- [`6209997`](https://github.com/AshikNesin/groot/commit/620999778ed329ee20b55f810f80b368db158dd4) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Select: the menu gets `p-1` on its viewport (it sat on `SelectGroup`, so ungrouped items touched the menu's edge), triggers default to `w-full` instead of `w-fit` so they match the inputs beside them (pass a width class, e.g. `w-fit`, for compact triggers), and the menu aligns to the trigger's start edge instead of centring.

- [`8ab9eee`](https://github.com/AshikNesin/groot/commit/8ab9eeee9b3029330f8f70d06e6cf31b3f3eb42f) Thanks [@AshikNesin](https://github.com/AshikNesin)! - `SelectContent` now defaults to `position="popper"`, a dropdown anchored below the trigger and at least as wide as it. The previous default, Radix's `"item-aligned"`, opened the list on top of the trigger, covering the selected value and the fields around it. Pass `position="item-aligned"` to keep the old behaviour.

## 0.7.2

### Patch Changes

- [`aba55a5`](https://github.com/AshikNesin/groot/commit/aba55a5205f5c05137f1203af639f8b2e5dcd108) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Login and auth UX fixes from a production friction audit:

  - Login failure toast maps 401 to "Invalid email or password." instead of surfacing the raw Axios message ("Request failed with status code 401"); network failures get a friendly line too. Same for passkey sign-in.
  - Logout from the user menu shows a "Signed out" toast.
  - The login page's right brand panel follows dark mode (`dark:bg-card`) instead of rendering a pure-white slab next to the dark form.
  - Dropdown submenus open with a small `sideOffset` so they no longer overlap their parent menu.

  - The command palette now closes on outside click / overlay tap (it opted
    into `dismissOnOutsideClick`); previously only Escape or running a
    command dismissed it.

## 0.7.1

### Patch Changes

- [#123](https://github.com/AshikNesin/groot/pull/123) [`297f957`](https://github.com/AshikNesin/groot/commit/297f957bc0fcda60dcb63deb770bda7860e92b7e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Complete the typecheck graph: add a client typecheck script and CI step, and a coverage guard that fails when a source file belongs to no checked project. Repo-owned `.d.ts` files under the covered roots are typechecked in a dedicated skipLibCheck:false pass instead of counting toward coverage unchecked. The two live fixes touch kit source: the jobs client re-export path in `packages/jobs/src/client/types.ts`, the `cn` import in `packages/shell/src/components/PasskeyManager.tsx`, and the tooltip entry added to the `packages/ui/src/index.ts` barrel (tooltip.tsx existed since e997f40 but was never exported from the barrel before this PR), so the three kit packages carry the same patch as the root.

- [#127](https://github.com/AshikNesin/groot/pull/127) [`73677b0`](https://github.com/AshikNesin/groot/commit/73677b01da2163aca4d8c78c35f637b124a58b5e) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Add a compiled consumer fixture for the shipped kit surface, an explicit exports map for @groot/ui and @groot/jobs, and a guard that fails when the map and the fixture drift.

## 0.7.0

### Minor Changes

- [`960a9c1`](https://github.com/AshikNesin/groot/commit/960a9c15e059e49b2edcfb837875c9efc399190d) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add DLS composition components: DataField/DataFields, StatTile, listRowClass

  Ships the recurring higher-order patterns the DLS audit found hand-rolled across groot and the child projects (nesins-finance-api alone had 9 files of drifting dt/dd display fields; list-row hover treatments appeared in 86 child files).

  - `@groot/ui/display` (new): `DataField` (label/value pair, `dt`/`dd`, meta-label typography) + `DataFields` (responsive 2→4 col grid wrapper). The display counterpart to form-`Field` from `@groot/ui/form`.
  - `@groot/ui/stat-tile` (new): `StatTile` — meta label + optional icon + `statClass` value, with a clickable/active variant for filter-stats (JobsStats' pattern).
  - `@groot/ui/list-row` (new): `listRowClass` / `listRowGridClass` — the interactive list-row treatments as class constants (`tableColumnHeaderClass` precedent; rows stay semantic elements). Unblocks child projects against the new transition-colors gate rule on next sync.
  - Consumers reconciled: JobOverview (local `Field` deleted), JobDetail singleton section, JobsStats (inline tile → `StatTile`), JobsTable (both row variants), ScheduledJobsPanel, Todos, PasskeyManager.
  - Docs: `docs/features/dls.md` gains a composition-components section (with the pull-don't-push doctrine); `docs/features/client.md` rules table extended.

### Patch Changes

- [`e95a091`](https://github.com/AshikNesin/groot/commit/e95a09100a8459eab096df4d414ba081d8454112) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Introduce the DLS: a closed type scale, Kumo-adapted rules, and enforcement

  Establishes the repo's Design Language System as a written spec plus enforced rules — built on the existing stack (Tailwind v4 + Radix/shadcn + cva), with Cloudflare's Kumo as reference, not dependency.

  - `@groot/ui/typography` (new): `Text` component + exported classes — `titleClass`, `h1Class`, `statClass`, `displayClass`, `monoClass`, `metaLabelClass`. The type scale is now closed; pages never pick `text-*` sizes ad hoc. `tableColumnHeaderClass` now equals `metaLabelClass` (one definition of the meta-label idiom).
  - 4 new gate rules in `scripts/check-design-tokens.ts` (9 total): `tracking-modified` (no `tracking-*`, except `metaLabelClass`), `font-bold` (banned; `font-semibold` is max), `transition-colors-hover` (instant color hover in pages; primitives exempt as the motion layer), `inline-mono-full-step` (inline mono at `text-[0.9em]`). `allow` lists now support directory-prefix entries.
  - Drift reconciled: `tracking-tight` removed from 8 headings; local meta-label copies in jobs → `tableColumnHeaderClass`; inline `font-mono text-sm` → `text-[0.9em]`; `transition-colors/all` removed from 18 page/shell sites (primitives keep theirs). Login h1 uses `h1Class`; marketing h2 uses `displayClass`.
  - Docs: `docs/features/dls.md` (spec + rationale + rejected alternatives); rules table extended in `docs/features/client.md`; AGENTS.md index link.
  - Agent skill: `.agents/skills/groot-dls/SKILL.md` — the distilled non-negotiables for AI sessions.

## 0.6.0

### Minor Changes

- [`9e5602a`](https://github.com/AshikNesin/groot/commit/9e5602a68d11df36357165df982f71cb8d6c2a79) Thanks [@AshikNesin](https://github.com/AshikNesin)! - feat: restore child-project primitives removed by the v2.6.0 dead-code audit

  The v2.6.0 simplification pass verified "zero importers" via the in-repo
  import graph — the right bar for app code, the wrong bar for a boilerplate's
  shipped surface. Child projects (nesins-finance being the reference fork)
  consumed these within months of forking, and their removal forces every
  consumer to vendor copies that then drift. Restored on proven child-project
  demand:

  - `@groot/ui`: `alert`, `select`, `pagination`, `tooltip` primitives and
    barrel exports (select alone had 30 importers in the first child project).
    The barrel now documents that this package is the component kit shipped to
    child projects — absence of in-repo importers is not dead code.
  - `@groot/core/logger`: `logPerformance` (duration-escalating performance
    record) and the breadcrumb subsystem (`addBreadcrumb` /
    `getBreadcrumbs` / `clearBreadcrumbs`, context wiring, `buildErrorContext`
    attachment) — used by child projects' job and ingestion instrumentation.
  - `@groot/core/storage`: `copyFile` (404-guarded object duplication for
    workflow/template-style derived files).

  `@groot/jobs` worker now emits a `logPerformance` record per completed/failed
  job (real in-repo consumer; slow jobs escalate to `warn` at >5s), and each
  restored surface ships with tests: breadcrumbs (context isolation, 50-cap),
  logPerformance (level escalation, record shape), copyFile (happy path, 404,
  independence), and Alert/Select/Pagination/Tooltip component tests.

  Not restored (no child-project demand, pure aliases): `createLogger` (use
  `logger.child`), `parseLimit`, the storage DTO type aliases, and the 16
  date helpers removed from `@groot/shell/lib/date.utils`.

## 0.5.0

### Minor Changes

- [`18e3200`](https://github.com/AshikNesin/groot/commit/18e3200e3a34db550672c49aa2c5683a4f261b11) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Codebase simplification pass — dead code, duplication, API surface

  Audit-driven cleanup, no behavior changes. Verified green across every layer: typecheck, lint, 211 unit tests, full build, 6 e2e tests. All removals were verified to have zero real consumers via import-graph resolution.

  Dead code (~1,300 LOC across 22 files):

  - date/shell lib helpers with zero callers (25→9 date fns; dropped `formatCurrency`, `debounce`, `truncate`, `getInitials`)
  - one-line Prisma pass-throughs in auth/passkey services; never-wired `auth.deleteUser`, `storage.copyFile`, 6 storage DTO aliases
  - vestigial breadcrumb subsystem (zero `addBreadcrumb` callers), dead `createLogger`/`logPerformance`/`parseLimit`/`useBulkUpload`/`todoJobOptions`
  - 4 orphan ui primitives: `alert`, `pagination`, `select`, `tooltip` (423 lines, zero real importers)

  Duplication:

  - The jobs client `Job`/`ScheduledJob` types now alias the server adapter's `QueueJob`/`ScheduledJobInfo` instead of maintaining a second drifting 19-field shape
  - `withJobToast` helper replaces 15 identical try/toast/catch blocks in `useJobs`/`useJobDetail`
  - `TextInputDialog` consolidates the CreateFolder/Rename dialogs

  Also fixes pre-existing breaks on main: the job-logger level gate was typed `pino.LevelWithSilent` (root tsc exited 2), the pretest hook resolved the DEV database when NODE_ENV wasn't set (now `NODE_ENV=test` everywhere; `ensure-test-db.ts` refuses to run when `TEST_DATABASE_URL` is unset), and login + todos e2e specs drifted from the UI copy.

## 0.4.0

### Minor Changes

- [`399ee35`](https://github.com/AshikNesin/groot/commit/399ee35d36a4bae5fcd3df68b481170d6f68da53) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Add the missing state primitives and converge the badge/table surfaces so pages stop hand-rolling them.

  - **New `EmptyState` / `ErrorState`** — one canonical icon + title + description + action shape, replacing the six divergent empty/error stacks that had grown across Todos, Jobs, Storage, Settings, and Passkeys.
  - **`LoadingState`** now accepts `size` and `className`, so surfaces needing a fixed height (e.g. `h-96` inside a card) can use it instead of wrapping `LoadingSpinner` in a bespoke box.
  - **`StatusBadge` is now built on `Badge`**, inheriting its pill shape and typography. It previously rendered as an unrounded rectangle at `text-[11px]`, so the same semantic looked different depending on which component a page reached for. Status pills change appearance slightly as a result.
  - **`Table` now matches the app's real table density** (`px-4 py-3` cells, `px-4 py-2.5` heads) and `TableHead` applies the shared uppercase column-header style. The new **`tableColumnHeaderClass`** export lets grid-based tables (whose rows are links, so they can't use `<th>`) share that exact token instead of redeclaring it locally.
  - `LoadingSpinner` uses `size-*` shorthand.
  - **New generic skeleton family** — `SkeletonCard` (title bar + body lines, or a custom body via `children`), `SkeletonList` (rows with optional leading block, secondary line, trailing pill), and `SkeletonTable` (header band + per-column bars) join the base `Skeleton`. Pages compose these instead of defining per-page skeleton components. **Breaking-ish:** the old `SkeletonList` variant API (`count`/`variant` with hardcoded TableRow/Card/ListItem/Text shapes) is replaced by the new row-oriented props (`rows`/`leading`/`secondaryLine`/`trailing`); it had no consumers in this repo.

## 0.3.0

### Minor Changes

- [#103](https://github.com/AshikNesin/groot/pull/103) [`90c30e0`](https://github.com/AshikNesin/groot/commit/90c30e02b09c3e355bd8a0aa0f431006dd55431b) Thanks [@exe-dev-github-integration](https://github.com/apps/exe-dev-github-integration)! - Add `GrootUIProvider` — a single root provider composing `ConfirmProvider` and the `Toaster`. App authors now mount one `<GrootUIProvider>` instead of remembering to wire up each cross-cutting UI provider individually (previously a hidden, transitive requirement for any consumer of `useConfirm()`). The individual exports remain available for callers that need finer control.

## 0.2.2

### Patch Changes

- [#102](https://github.com/AshikNesin/groot/pull/102) [`011c6d5`](https://github.com/AshikNesin/groot/commit/011c6d5595ea9e4fff8911f56e497e497aecb380) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Fix pg-boss jobs list showing blank metadata; replace native confirm with a styled dialog

  The jobs dashboard table was missing data for pg-boss (Postgres) jobs: the
  "Started" column showed "—", "Created" showed "N/A", retry counts read 0, and
  expire/keep-until/dead-letter were empty — for _every_ job in the list (active
  jobs most visibly, since they always have a `started_on`). The stats counts at
  the top of the page were correct; only the per-row metadata was broken.

  Root cause: the raw-SQL dashboard queries (`getJobs`/`getJobsByState`/
  `getFailedJobs`) aliased columns to lower-case keys (`startedon`), but the
  shared `normalizeBossJob` reads pg-boss's camelCase shape (`startedOn`), so
  every camelCase field resolved to `undefined` → null/empty/0. Only
  `getJobById` (pg-boss's own accessor) was correct, which is why the detail
  page showed the right values. Fixed by aliasing the raw-SQL projection to
  camelCase (double-quoted so Postgres preserves case), matching the shape
  `normalizeBossJob` reads, so both paths agree.

  Also replaces every native `window.confirm()` — jobs page (bulk re-run,
  purge-by-state, delete job, cancel scheduled job) and storage page (delete
  files, delete folder) — with a new shared `ConfirmProvider`/`useConfirm`, a
  thin imperative convenience layer over a Radix `AlertDialog` primitive (a port
  of shadcn's `alert-dialog`). Both live under `@groot/ui/primitives` so callers
  know they are composed/Radix-backed, not direct shadcn re-exports. Using
  AlertDialog gives correct confirm semantics: the dialog can ONLY be closed by
  the action/cancel buttons or Escape (not by clicking the overlay), so a
  confirmation can never be dismissed accidentally. `Button` now exports a named
  `ButtonProps` so the alert-dialog action/cancel slots compose with the shared
  button variants (destructive, outline).

## 0.2.1

### Patch Changes

- [`b0a391b`](https://github.com/AshikNesin/groot/commit/b0a391b85274ab8cf2f6837b8dda4dadf6f716a1) Thanks [@AshikNesin](https://github.com/AshikNesin)! - Improve form field spacing and consistency

  The shared `form.tsx` primitives now apply more consistent spacing
  between fields. Updated the job dialogs (Add/Edit/Schedule) and
  AppSettings form to use the improved form components for uniform
  vertical rhythm across forms.

## 0.2.0

### Minor Changes

- [`83b3a6f`](https://github.com/AshikNesin/groot/commit/83b3a6f1ce34a28299b00f18645faabf3e9569a8) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: unify API client, form handling, and server response flow

  A cross-cutting refactor of how the frontend talks to the API and how
  controllers shape responses, plus a shared Form primitive.

  ## @groot/core

  - Removed the `*System` namespace barrels (`AISystem`, `AuthSystem`,
    `ErrorSystem`, `KVSystem`, plus the passkey/settings/storage equivalents).
    Callers now use direct named imports instead of convenience namespaces.
  - Added `utils/controller.utils.ts` with `requireUser(req)` and
    `validatedBody<T>(req)` helpers, replacing repeated inline `req.user` /
    `req.body as` boilerplate across controllers.
  - Added `utils/api-response.utils.ts` to standardize controller response
    shapes.
  - Extracted shared Zod field shapes (`emailField`, `passwordField`) in
    `auth.validation.ts` so the client can reuse them for form validation
    (single source of truth).
  - Streamlined `error-handler`, `error-response`, `route-handler`, and
    `validation` middlewares.

  ## @groot/ui

  - Added a `Form` component (`form.tsx`) with `react-hook-form` integration and
    field helpers.

  ## @groot/shell

  - Reworked `lib/api.ts` (the `apiClient`) for simpler, more consistent request
    handling.
  - Added `useToastMutation` hook to standardize mutation + toast feedback.
  - Refactored `Login`, storage dialogs (`CreateFolderDialog`, `RenameDialog`),
    `PasskeyManager`, `AppSettings`, and the `useStorage` / `useAppSettings`
    hooks to build on the new Form component and apiClient.

  ## @groot/jobs

  - Refactored the client API layer (`api.ts`), `useJobs`, `useJobDetail`, and
    `JobsTable` to align with the new apiClient patterns.

## 0.1.0

### Minor Changes

- [#64](https://github.com/AshikNesin/groot/pull/64) [`ae54b49`](https://github.com/AshikNesin/groot/commit/ae54b4920f39b2dbd9432298855210cb4752cd57) Thanks [@AshikNesin](https://github.com/AshikNesin)! - refactor: reorganize codebase architecture

  - Flattened the `packages/` directory, merging `server`, `logger`, and `database` into `core`.
  - Renamed `client` to `shell`.
  - Moved boilerplate `auth`, `settings`, and `storage` modules out of `apps/web/src/client/pages` and into `@groot/shell`.
  - Replaced all legacy paths with their new equivalents in all codebase documentation, tests, and comments.
