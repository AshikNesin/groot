---
"groot": patch
"@groot/jobs": patch
---

- A job, schedule or job log whose `data` or `output` is not valid JSON reads as
  the text it holds. One such row made the jobs list a `500` and, once due, stopped
  the whole queue. A job with a schema now fails alone on such a row. A handler
  from `registerJobHandler()` gets the text. There is no migration.
- R17 also reports `apiClient` when it is destructured or passed on from
  `import * as api`, named with a string, loaded with `import()`, or re-exported
  with `export *`. In a child project these are warnings, as the rest of R17 is.

If you copied the todos slice, make two changes in your copy:

1. In its `*.mcp.ts`, send dates with `toJSON()`, not `toISOString()`. One row with
   a date that cannot be read otherwise fails the whole list tool.
2. In its `*.schema.ts`, add a `.refine()` to the update schema that asks for at
   least one field. A `PUT` with `{}` is otherwise a `500`.
