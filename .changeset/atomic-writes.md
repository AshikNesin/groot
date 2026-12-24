---
"groot": minor
"@groot/core": minor
"@groot/jobs": patch
---

A write no longer trusts an earlier read that another request can outdate.

- New `KvStore.update(key, change, ttlMs?)` changes a value based on its current one without losing a racing update. It throws if `change` returns `undefined` or a promise. `KvStore.has` is deprecated: decide with `take`, `add`, `update` or `claim`, and read with `get`.
- Of two racing passkey sign-ins that send the same signature count, as a cloned authenticator does, one signs in. Both did.
- A login that re-hashes an old password no longer overwrites a password changed meanwhile.
- First-run setup inserts one account however many requests race. It used to insert each and delete the losers, and a request that stopped halfway left a second admin.
- The loser of a race answers the right error: 409 "User with this email already exists" for one email created twice, 404 for one passkey deleted twice, and 404 for a file deleted while it is copied.
- `enqueue` with a `singletonKey` queues the job when the holder of the key finishes meanwhile. It used to throw.
- New lint rule R15: `pnpm check` fails when a function reads a table or kv key and then writes it, unless the write's `WHERE` checks more than the row's identity.

To upgrade a child project: where R15 fires, put what the read checked in the write's `WHERE`, or add `onConflictDoNothing()` to an insert, and treat an empty `RETURNING` as "someone else got there first". Where the write does not depend on the read, disable the line with `// oxlint-disable-next-line repo/no-read-then-write -- <reason>`. "Writes that depend on a read" in `docs/guides/development.md` has the cases. `AGENTS.md` does not sync, so add R15 to the enforcer column of its rule table, or the "Rule table" gate fails.
