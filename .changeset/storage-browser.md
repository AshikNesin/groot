---
"@groot/shell": minor
---

feat(shell): one storage browser module, `useStorageBrowser()`

The Storage page's state and handlers lived in `useStorageActions()`, which
returned 25 members to its one caller, and had two bugs: the file selection
was cleared only when the page itself navigated, so after a link reset
`?path` "Delete N files?" deleted files from a folder no longer on screen; and
a single-file delete neither confirmed nor left the selection.

- `useStorageBrowser({ onView? })` (`@groot/shell/pages/storage/hooks/useStorageBrowser`)
  returns `{ files, isLoading, path, crumbs, selection, dialog, actions, fileActions, pending }`.
  The selection is derived from the listing on screen and forgotten on a
  folder change. Every operation runs through `useAction`, so each confirms
  (single-file delete included), toasts and invalidates the same way.
- `fileActions(file)` is one list of actions that `DesktopFileRow` and
  `MobileFileCard` both render: the mobile card gains Rename and Delete for
  files. Both rows now take `actions` (and `onToggle`, `onNavigate`) instead
  of one callback per action; their checkboxes are labelled `Select <name>`.
- `useStorage.ts` gains `storageKeys`, `storageApi`, `downloadFile` and
  `viewFile` (they reject instead of toasting); blob handling left the row
  components.
- Deprecated: `useStorageActions()` (now a wrapper over the browser; its
  `createFolder` and `renameFile` members carry only `isPending`) and
  `handleDownload` / `handleView`.
