---
"groot": minor
"@groot/ui": patch
"@groot/shell": patch
"@groot/jobs": patch
---

`pnpm check` fails on a promise nobody awaits, a Drizzle statement included.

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
