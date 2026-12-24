# Key-value store

A JSON key-value API over the `kv` table (`packages/core/src/kv/index.ts`). It
runs wherever the database runs (better-sqlite3 on Node, D1 on Workers) and
needs no extra service. The boilerplate uses it for app settings
(`APP_SETTING:` namespace), passkey challenges (`passkey:challenge:`
namespace, five-minute TTL, consumed on first use with `take`) and the job
tick's housekeeping slot (`claim`).

## API

```ts
import { kv, createNamespaceKv, purgeExpiredKv } from "@groot/core/kv";

await kv.set("feature:flags", { beta: true });
await kv.set("otp:123", "482913", 5 * 60 * 1000); // third argument: ttlMs (0 or omitted: no expiry)
const flags = await kv.get<{ beta: boolean }>("feature:flags");
await kv.delete("otp:123"); // → true when a row was removed
await kv.take("otp:123"); // → the value, removed in the same statement; undefined if missing or expired
await kv.update<number>("visits", (n) => (n ?? 0) + 1); // → the value written; racing updates all count
await kv.claim("digest:daily", 24 * 60 * 60 * 1000); // → true for at most one caller per interval
await kv.list("feature:"); // → [{ key, value }]
await kv.clear("feature:"); // → number of rows deleted

const cache = createNamespaceKv("cache"); // keys stored as "cache:<key>", returned without the prefix
await cache.set("users", [1, 2, 3], 60_000);
```

| Method                        | Behaviour                                                                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get(key)`                    | `undefined` when missing or expired (an expired row is deleted on read)                                                                                                                |
| `set(key, value, ttlMs?)`     | Upsert; the value is `JSON.stringify`-ed                                                                                                                                               |
| `add(key, value, ttlMs?)`     | Insert only, in one statement: `false` (nothing written) when a live entry holds the key; an expired one is replaced                                                                   |
| `update(key, change, ttlMs?)` | Write `change(current)` only if the entry is still `current`, else run `change` again on the new value; returns the value written. Throws if `change` returns `undefined` or a promise |
| `has(key)`                    | Deprecated. The answer can be out of date by the next line                                                                                                                             |
| `delete(key)`                 | `true` when a row existed                                                                                                                                                              |
| `take(key)`                   | Delete a live entry and return its value in one `DELETE … RETURNING`                                                                                                                   |
| `claim(key, intervalMs)`      | One compare-and-set upsert: `true` at most once per interval                                                                                                                           |
| `list(prefix?)`               | Live entries whose key starts with `prefix` (`_`/`%` are escaped)                                                                                                                      |
| `clear(prefix?)`              | Delete every key with the prefix, expired or not; returns the count                                                                                                                    |

Never read a key and then write it: another request can change it in between.
Each decision has one call that makes it: `take` uses a value once, `add`
writes a free key, `update` changes a value and `claim` runs a task once per
interval. Lint rule R15 fails on a `get` or `has` followed by a `set` or
`delete` of the same key. It has
[blind spots and one escape](../guides/development.md#writes-that-depend-on-a-read).

`take` is how a single-use value is consumed: of any number of concurrent
`take`s of one key, exactly one gets the value, so a challenge or one-time code
cannot be replayed between a read and a delete. `claim` stores the claim time
(epoch ms, readable with `get`) and only overwrites one at least `intervalMs`
old, so a periodic task runs once per interval across every process and
Workers isolate; the row expires with the claim.

A namespaced store applies its prefix to every method, so `cache.clear()` only
removes `cache:` keys. On the root `kv`, `clear()` with no prefix empties the
whole table, app settings and passkey challenges included.

## Expiry

`expiresAt` is enforced on read and swept by `purgeExpiredKv()` (through the
`kv_expires_at_idx` index), which the job tick's
[housekeeping](./jobs.md#the-tick-packagesjobssrcservertickts) runs at most
every ten minutes (Node poller or Workers cron). Housekeeping claims its own
last-run time in the `jobs:housekeeping:lastRunAt` key, so a root
`kv.clear()` only makes the next sweep run early. On Node with
`config.jobs.enabled` off there is no poller, so expired rows stay in the table
until read; they are never returned either way.

## Schema

The `kv` table is in
[`packages/core/src/database/schema.ts`](../../packages/core/src/database/schema.ts):
a text key, the value as JSON text, and an indexed `expiresAt`.

## When to use it

Settings, short-lived tokens and challenges, small caches. Use a real table for
relational data, and avoid high-frequency counters on the Workers free plan:
every `set` is a D1 row write, and writes are the scarcest
[free-plan quota](../guides/deploy-cloudflare.md#free-plan-limits-that-shaped-the-design).
This is a table in your SQLite/D1 database, not Workers KV.
