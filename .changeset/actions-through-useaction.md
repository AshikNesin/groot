---
"groot": minor
"@groot/shell": minor
"@groot/core": patch
---

A failed action always tells the person.

- `useUploadFiles`, `useDeleteFiles`, `useCreateFolder`, `useDeleteFolder` and `useRenameFile` (`@groot/shell/pages/storage/hooks/useStorage`) toast a failure; they showed nothing. Their signatures are unchanged and `mutateAsync` still rejects, so drop a failure toast of your own around them. They are deprecated in favour of `useStorageBrowser()` or `useAction`.
- An upload that stored only some files names at most three of the others. `failedFiles[].error` in the upload response no longer carries the storage error, which could name a path on the server's disk; the server logs it instead.
- `useToastMutation` without an `error` toasts "Something went wrong" instead of only logging. While the browser is offline, it and the hooks above fail at once and say so. They used to wait and send the write on reconnect.
- New lint rule R12: `pnpm check` fails on an import of `useMutation` or `MutationObserver` from `@tanstack/react-query`.

To upgrade a child project: move each raw `useMutation` to `useAction` from `@groot/shell/lib/feedback`. `AGENTS.md` does not sync, so add R12 to the enforcer column of its rule table, or the "Rule table" gate fails.
