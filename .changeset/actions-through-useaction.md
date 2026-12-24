---
"groot": minor
"@groot/shell": minor
---

A failed action always tells the person.

- `useUploadFiles`, `useDeleteFiles`, `useCreateFolder`, `useDeleteFolder` and `useRenameFile` (`@groot/shell/pages/storage/hooks/useStorage`) toast a failure; they showed nothing. `useUploadFiles` also names the files the server could not store. Their signatures are unchanged and `mutateAsync` still rejects, so drop a failure toast of your own around them. They are deprecated in favour of `useStorageBrowser()` or `useAction`.
- `useToastMutation` without an `error` toasts "Something went wrong" instead of only logging. While the browser is offline, it and the hooks above fail at once and say so. They used to wait and send the write on reconnect.
- New lint rule R12: `pnpm check` fails on a `useMutation` import from `@tanstack/react-query`. In a child project, run the action through `useAction` from `@groot/shell/lib/feedback`.
