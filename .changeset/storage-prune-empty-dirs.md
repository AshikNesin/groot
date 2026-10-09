---
"groot": patch
"@groot/core": patch
---

fix(storage): prune emptied directories after folder delete on the local driver

`deleteFolder` removed every object under the prefix, but the fs adapter leaves the now-empty directories on disk — `local/uploads` accumulated empty husks forever. Invisible in the UI (listings are file-driven) but a real disk leak; S3 has no on-disk directories so it was unaffected. The service now walks the deleted prefix bottom-up after the batch delete and `rmdir`s emptied directories, with a containment guard so a crafted folder path can never escape the uploads root.

The uploads root moved to a shared `LOCAL_UPLOADS_ROOT` constant (`storage/files.ts`) so the adapter config and the prune can't drift apart. Regression-locked by unit tests (nested folder prune, trailing-slash validation) and an on-disk assertion in the storage e2e folder-lifecycle test.
