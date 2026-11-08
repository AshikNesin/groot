---
"@groot/shell": minor
---

fix(shell): reset the React Query cache on every session change

Query keys (`["passkeys"]`, `["app-settings"]`, `["todos"]`) say nothing about
the user, so after one account signed out and another signed in within the
5-minute `staleTime`, the second was served the first one's cached data (its
passkeys on the Security page, for one). `@groot/shell/lib/query-client` now
owns the client: `createShellQueryClient(overrides?)` carries the defaults
(`SHELL_QUERY_DEFAULTS`), and `<ShellQueryProvider client={…}>` resets the
cache whenever the auth store's `generation` changes (sign-in, sign-out and a
session-invalid 401): inactive queries and the mutation cache are dropped,
mounted queries lose their data and refetch as the new session.
`bindQueryClientToSession(client)` does the same for a client provided some
other way.

Child projects: in `main.tsx`, replace `new QueryClient({...})` and
`QueryClientProvider` with `createShellQueryClient()` and `ShellQueryProvider`.
