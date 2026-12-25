# Deploying on Cloudflare Workers

The same app, on the free plan: the Worker serves the API, D1 is the database,
an R2 bucket holds uploads, Static Assets serve the built client, and one cron
trigger runs the job tick. Everything is declared in `wrangler.jsonc`; the
entry is `apps/web/src/server/entry.worker.ts`.

## What maps to what

| Concern  | Node                                 | Workers                                                                                                                 |
| -------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Database | `better-sqlite3` file                | D1 binding `DB` (`drizzle(env.DB)`)                                                                                     |
| Uploads  | `./local/uploads`                    | R2 binding `STORAGE` (`r2Storage(env.STORAGE)`)                                                                         |
| Client   | `dist/client` served by Hono         | Static Assets from `dist/client`, SPA fallback; the paths in `run_worker_first` (`wrangler.jsonc`) hit the Worker first |
| Jobs     | poller every 5 s                     | cron `* * * * *` → `scheduled` → `runTick()`; queueing a job also runs a tick through `ctx.waitUntil`                   |
| Env      | `.env` / platform vars               | `vars` in `wrangler.jsonc` + `wrangler secret put`                                                                      |
| Errors   | `@sentry/node`, from `config.sentry` | `@sentry/cloudflare` (`withSentry`), from `config.sentry`                                                               |
| Logs     | stdout                               | Workers Logs (`observability.enabled`)                                                                                  |

## Step by step

1. **Log in**: `pnpm exec wrangler login`.
2. **Create the database**: `pnpm exec wrangler d1 create groot` and paste the
   returned id into `d1_databases[0].database_id` in `wrangler.jsonc`.
3. **Create the bucket**: `pnpm exec wrangler r2 bucket create groot-uploads`
   (or change `bucket_name`).
4. **Set the public domain**: in `wrangler.jsonc` → `vars`, set `RP_ID` to
   the hostname and `ORIGIN` to the `https://` origin the app will be served
   from (`<name>.<account>.workers.dev` or a custom domain), and `RP_NAME` if
   you like. `NODE_ENV` stays `production`. Rename `name` for a new project.
5. **Migrations** need no step: the Worker applies pending files from
   `apps/web/drizzle/` on its first request after each deploy (bookkeeping in
   wrangler's `d1_migrations` table, so `pnpm db:migrate:worker` still works
   if you prefer to migrate ahead of a deploy).
6. **Secrets**: `pnpm exec wrangler secret put JWT_SECRET_KEY` (≥ 32 chars) and
   `pnpm exec wrangler secret put ADMIN_AUTH_KEY`; optionally `SENTRY_DSN`.
   The Worker refuses to boot in production without them.
7. **Deploy**: `pnpm deploy:worker` (builds the client, then `wrangler deploy`).
8. **First user** — there is no seed script on Workers. Open the app and
   create it at `/setup` (open only while no user exists), or use the admin API:

   ```bash
   curl -X POST https://groot.example.workers.dev/api/v1/auth/users \
     -H "Content-Type: application/json" \
     -H "X-Admin-Auth-Key: <ADMIN_AUTH_KEY>" \
     -d '{"email":"you@example.com","password":"a-long-password"}'
   ```

9. **Check**: `curl https://…/health`, then sign in. A later schema change is
   `pnpm db:generate`, commit, `pnpm deploy:worker`; the migration runs on the
   first request.

## Local development on workerd

```bash
pnpm dev:worker                                       # builds the client, runs wrangler dev on http://localhost:8787
                                                      # (local D1 is migrated on the first request)
pnpm check:worker                                     # dry-run bundle into tmp/worker-build (`pnpm verify` runs this)
```

`wrangler dev` uses `vars` from `wrangler.jsonc`, which set `NODE_ENV=production`,
so the production checks apply locally too. Copy `.dev.vars.example` to the
git-ignored `.dev.vars`, fill both secret values (generate them with the
command in the template), and keep the `RP_ID` and `ORIGIN` it points at
`localhost:8787`. The template ships no values, so the Worker refuses to boot
until you fill them in.

The client is served from `dist/client` without HMR; rerun
`pnpm build:client` (or `pnpm dev:worker`) after client changes. To fire the
cron handler locally, run `pnpm exec wrangler dev --test-scheduled` and request
`/__scheduled`.

## Free-plan limits that shaped the design

| Resource      | Free plan (check Cloudflare's pricing page for current numbers) | What it means here                                                                                                                                    |
| ------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requests      | 100,000 / day; static assets do not count                       | Only the `run_worker_first` paths in `wrangler.jsonc` and cron fires are billed                                                                       |
| CPU time      | 10 ms per request and per cron run                              | Passwords use PBKDF2 at 100,000 iterations (bcrypt would blow the budget); keep handlers and job batches small; waiting on D1/R2/fetch does not count |
| D1            | 5 GB, 5 M rows read / day, 100 k rows written / day             | App data, jobs, schedules, logs and the kv table all live here; the per-minute tick reads a few rows                                                  |
| R2            | 10 GB, 1 M class A + 10 M class B operations / month            | Uploads; downloads stream through the API (bindings have no signed URLs)                                                                              |
| Cron triggers | 5 per account                                                   | groot uses one (`* * * * *`)                                                                                                                          |
| Workers KV    | 1,000 writes / day                                              | Not used: the `kv` table lives in D1                                                                                                                  |

## Notes

- **Migrations run on the first request** of an isolate (`migrateD1()` in
  `@groot/core/database/d1`, fed by `apps/web/drizzle/index.ts`, which
  `pnpm db:generate` regenerates). Two isolates racing is safe: D1 applies each
  file in one batch and the second isolate sees it recorded. The Node entry
  applies the same files on boot through `openDatabase()` in
  `apps/web/src/server/db/node.ts`.

- **Jobs run inside the request or the cron invocation** and share its CPU
  budget. Long work should be split into several jobs.
- **Workspace packages** resolve through the `exports` map in each
  package's `package.json`, so wrangler bundles the TypeScript sources directly.
- `wrangler.jsonc` and `apps/web/drizzle/**` are app-owned and never synced
  from the boilerplate.

## Rate limits on Workers

`config.rateLimits` sets windows of 15 minutes. On Node one process counts
every request, so those limits hold exactly. On Workers each isolate counts in
its own memory, and a caller's requests land on whichever isolates serve them,
so the limit is effectively multiplied by the number of isolates and resets
when one is evicted.

A `ratelimits` binding counts across isolates instead, and the entry's
`cloudflareRateLimitStore(bindings)` uses one named for a limiter
(`AUTH_RATE_LIMITER`, `ADMIN_RATE_LIMITER`, `STORAGE_RATE_LIMITER`,
`UPLOAD_RATE_LIMITER`, `OAUTH_RATE_LIMITER`) when it is present. `wrangler.jsonc` ships none, with a
commented example, because a binding cannot express the app's policy:

- Its `period` must be **10 or 60 seconds**; `wrangler deploy` refuses any
  other value, so a 15-minute window is not available.
- Its limit applies **per Cloudflare location**, and is approximate: requests
  can exceed it while counts update in the background.
- It enforces the limit and period set in `wrangler.jsonc`, not
  `config.rateLimits`, and reports no counts, so responses carry no
  `RateLimit-*` headers.

So enabling bindings is a trade-off between two kinds of inaccuracy. Either
way, keep the per-isolate counting as the fallback and rate limit anything
that writes.

| Bindings set to                  | What it means for login (`config.rateLimits.auth` is 20 per 15 min)                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `period: 60`, about `limit / 15` | The same average rate (20 per 15 min is about 1 a minute), counted across isolates. The allowance renews every minute rather than every 15. |
| `period: 60`, the full `limit`   | 20 a minute, 15 times the configured rate, but one count across isolates.                                                                   |

The client is `cf-connecting-ip` (`cloudflareClientAddress`).
