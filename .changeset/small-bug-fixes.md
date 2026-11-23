---
"@groot/core": patch
"@groot/shell": patch
"@groot/ui": patch
"@groot/web": patch
---

Smaller fixes, each with a test that failed before it.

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
