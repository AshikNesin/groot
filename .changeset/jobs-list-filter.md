---
"@groot/jobs": major
---

feat(jobs): the jobs list filter behind one interface, with server-side search

- **`useJobsFilter()`** (new `@groot/jobs/client/useJobsFilter`) owns the
  list's URL params (`?state&queue&search&datePreset&page`). Its intent
  setters (`setState`, `setQueue`, `setSearch`, `setPreset`, `clear`) go back
  to the first page; `goToPage` pages. `listParams()` maps the filter to the
  list endpoint's params, and `filterKey` changes with the filter and the page
  (`Jobs` keys `JobsTable` on it to clear the row selection).
- **Date presets are stored by name.** `?datePreset=today` used to be written
  with the absolute dates of the day it was clicked, so a shared link went
  stale; the preset is now resolved when the query runs. Old `startDate` and
  `endDate` URL params are ignored.
- **Search runs on the server.** `GET /api/v1/jobs` takes `search` (a
  substring of the job's name or id, case-insensitive; `getJobs()` takes it as
  an option), so a search pages through every match and `total` counts them
  all. It used to filter only the 50 rows of the current page and report that
  page's matches as the total.
- **Changed props.** `JobsStats` and `JobsFilters` take `filter` (from
  `useJobsFilter()`), and `JobsTable` takes `state`, `page` and `onPage` in
  place of `queryParams` and `setQueryParams`. `useJobs()` returns `filter`
  in place of `queryParams`, `setQueryParams`, `handlePresetChange`,
  `handleClearFilters`, `activeSecondaryTab` and `hasActiveFilters` (all on
  the filter now). `JobsQueryPatch` (`@groot/jobs/client/constants`) is
  deprecated and removed in the next major.
