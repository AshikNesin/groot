---
"@groot/core": minor
"@groot/jobs": patch
---

feat(core): `KvStore.take` and `KvStore.claim`, single-statement consume and claim

- **`take(key)`** deletes a live entry and returns its value in one
  `DELETE … RETURNING` (`undefined` when missing or expired). Of any number of
  concurrent `take`s of one key, exactly one gets the value.
- **`claim(key, intervalMs)`** is one compare-and-set upsert that returns
  `true` for at most one caller per interval, across processes and Workers
  isolates. The value is the claim time in epoch ms; the row expires with the
  claim.
- **Fix: passkey challenge replay.** Verification consumed a challenge with
  `has()` then `delete()`, so two concurrent verifications of one challenge
  could both pass. It now uses `take`.
- `@groot/jobs`: the tick's housekeeping slot is claimed with `kv.claim`
  instead of a hand-written upsert on the `kv` table. The key and value format
  (`jobs:housekeeping:lastRunAt`, epoch ms) are unchanged, so existing rows
  keep working.
