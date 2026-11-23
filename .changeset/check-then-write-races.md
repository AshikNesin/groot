---
"@groot/jobs": minor
"@groot/core": patch
"@groot/web": patch
---

Fixes for races between a check and the write that follows it.

- **A `singletonKey` now allows one pending job, however many enqueues race.**
  The rule was only a lookup before the insert, and concurrent `addJob` calls
  interleaved around it: 50 at once produced 50 jobs. A unique index
  (`jobs_singleton_idx`, on name and key where the job is `created` or
  `active`) enforces it in the database. The migration first cancels duplicates
  a database may already hold, keeping a running job over a waiting one, else
  the earliest.
- **`kv.get()` no longer deletes a value written while it was expiring the old
  one.** The lazy delete of an expired row now matches the expiry it read.
- **Renaming a passkey is one statement scoped to its owner.** The ownership
  check and the update were separate, and a passkey deleted in between turned
  the rename into a `500`; it answers `404` now.
