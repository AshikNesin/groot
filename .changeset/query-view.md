---
"groot": minor
"@groot/shell": major
"@groot/jobs": major
"@groot/ui": minor
---

A page cannot show a failed or loading request as an empty one. Load data with `usePageQuery` and show it with `<QueryView>`, both from `@groot/shell/lib/query-view`. The query has no `data` to read, and the view requires a loading state, a `subject` that a failure names and, for a list, an empty state. A failure shows the server's message, or the offline sentence, with a Retry button. A failed refetch keeps the data on screen under a line that says so. When the app answers `403`, `404` or `410`, the failure replaces the data. With `neverStale`, any failure does.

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
5. Add the R16 row to the rule table in your `AGENTS.md`, or the "Rule table" gate fails: "Load page data with `usePageQuery` and show it with `<QueryView>`, never raw `useQuery`."
