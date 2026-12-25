# Setup guide

Everything needed to run the API, job queue and React client locally and in
production, on Node or on Cloudflare Workers.

## Prerequisites

- **Node.js 24** (`engines` in `package.json`) and **pnpm**.
- Nothing for the database: SQLite ships inside `better-sqlite3`.
- For Cloudflare: a Cloudflare account; `wrangler` is a dev dependency.

## Zero-config development

```bash
pnpm install
pnpm dev
```

Every environment variable has a development default, so no `.env` is needed.
Unset development secrets are generated randomly per process. To override,
copy `.env.example` to `.env` (git-ignored); `pnpm dev`, `pnpm db:seed`,
`pnpm db:migrate` and `entry.node.ts` load it with `process.loadEnvFile` when
present. No account is seeded: on a fresh database `/login` sends you to
`/setup` to create the first user.

## Environment variables

Validated once at boot by `parseEnv()` in `packages/core/src/env.ts`; the same
schema runs on Node (`process.env`) and Workers (bindings). Empty strings count
as unset. In production (`NODE_ENV=production`) the variables marked
**required** must be set; unset secrets are never generated there.

| Variable                                                                                | Dev default                                     | Production                       | Notes                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                              | `development`                                   | `production`                     | `test` is set by the test setup                                                                                                                                                                       |
| `DATABASE_URL`                                                                          | `file:./data/dev.db`                            | `file:/data/prod.db` (default)   | Node only; Workers bind D1. `:memory:` is accepted                                                                                                                                                    |
| `UPLOADS_DIR`                                                                           | `./local/uploads`                               | `/data/uploads` (default)        | Node only; uploads folder. Production default sits beside the database                                                                                                                                |
| `PORT`                                                                                  | `3000`                                          | injected by the host             | Node only                                                                                                                                                                                             |
| `JWT_SECRET_KEY`                                                                        | random per process                              | **required**, ≥ 32 characters    | HS256 signing key                                                                                                                                                                                     |
| `ADMIN_AUTH_KEY`                                                                        | random per process                              | **required**, ≥ 32 characters    | Value of the `X-Admin-Auth-Key` header; set it in `.env` to use the admin API locally                                                                                                                 |
| `RP_NAME`                                                                               | `Groot`                                         | optional                         | Passkey display name                                                                                                                                                                                  |
| `RP_ID`                                                                                 | `ORIGIN`'s hostname                             | optional, defaults from `ORIGIN` | Passkey relying party id; under portless see [Portless & HTTPS](./guides/portless-https.md)                                                                                                           |
| `ORIGIN`                                                                                | `http://localhost:3000`                         | **required**, `https://…`        | Passkey origin; must be a URL                                                                                                                                                                         |
| `CORS_ALLOWED_ORIGINS`                                                                  | empty (allows only the app's own `ORIGIN`)      | comma-separated list             | Only needed for cross-origin callers                                                                                                                                                                  |
| `TRUSTED_PROXIES`                                                                       | loopback and private networks                   | optional                         | Proxies whose `X-Forwarded-For` names the client; `none` trusts no proxy                                                                                                                              |
| `LOG_LEVEL`                                                                             | `debug` (dev) / `info` (prod) / `silent` (test) | optional                         | `trace` `debug` `info` `warn` `error` `fatal` `silent`                                                                                                                                                |
| `SENTRY_DSN`, `SENTRY_RELEASE`                                                          | unset                                           | optional                         | Error reporting through `config.sentry`; see [Sentry source maps](./guides/sentry-source-maps.md)                                                                                                     |
| `SENTRY_ORG`, `SENTRY_AUTH_TOKEN`, `SENTRY_PROJECT`, `SOURCE_COMMIT`                    | unset                                           | build-time only                  | Source map upload and the release name; not part of `envSchema`                                                                                                                                       |
| `TINY_AIGW_BASE_URL`, `TINY_AIGW_API_KEY`                                               | unset                                           | optional                         | tiny-ai-gateway for `@groot/ai`; the key is optional. Wins over Cloudflare when the URL is set; with no gateway set, an app can [find one on its tailnet](./features/ai-inference.md#on-your-tailnet) |
| `CLOUDFLARE_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_GATEWAY_ID`, `DEFAULT_MODEL` | unset                                           | optional                         | Read by app code that builds an `@groot/ai` client; see [AI inference](./features/ai-inference.md)                                                                                                    |
| `PUSHOVER_USER_KEY`, `PUSHOVER_API_TOKEN`                                               | unset                                           | optional                         | Push notification when the Node server starts in production                                                                                                                                           |
| `OTEL_*`                                                                                | unset                                           | optional                         | Node only; log export, listed in [Log export](./guides/log-export.md)                                                                                                                                 |

Non-secret settings (rate limits, job tuning, ...) are derived from these in
`packages/core/src/config.ts` and overridden in `apps/web/src/server/config.ts`;
[Config](./reference/config.md#env-vs-config) covers that split and what adding
a variable involves. LLM provider keys such as `OPENAI_API_KEY` are not in the
schema: `@groot/ai` reads no variable by itself, so an app that calls a provider
directly adds its key to its own env schema and passes it in.

Generate secrets with `openssl rand -base64 48 | tr -d '/+=' | cut -c1-48`.

## Local development

```bash
pnpm dev                 # http://localhost:3000, migrates + seeds first
pnpm dev:portless        # https://groot.localhost, optional (see Portless & HTTPS)
pnpm dev:worker          # the Worker in workerd with a local D1 + R2 (http://localhost:8787)
```

`pnpm dev` runs `scripts/dev.ts`: seed (which applies migrations), then
`tsx watch apps/web/src/server/entry.node.ts`. In development the Node entry
runs Vite in middleware mode, so the client has HMR on the same port as the API.
`GET /health` confirms the API is up.

## Production build (Node)

```bash
pnpm build        # dist/client (Vite) + dist/server/bundle.js (esbuild) + dist/server/drizzle
pnpm start        # node dist/server/bundle.js with NODE_ENV=production
```

The bundle applies pending migrations on boot, serves `dist/client` with an
SPA fallback (hashed assets cached for a year), starts the job poller, and
shuts down gracefully on `SIGTERM` (flips `/health` to 503, waits for the
in-flight job tick). Workspace packages are inlined; npm dependencies and
`better-sqlite3` stay external and come from `pnpm install --prod` on the host.
See [Deploy on Node](./guides/deploy.md).

## Cloudflare Workers

Same app, different entry (`apps/web/src/server/entry.worker.ts`): D1 for the
database, R2 for uploads, Static Assets for the client, one cron trigger for
jobs. Secrets are Worker secrets, non-secret vars live in `wrangler.jsonc`.
Step by step in [Deploy on Cloudflare](./guides/deploy-cloudflare.md).

## Database

One engine, SQLite, through Drizzle. The schema is TypeScript
(`packages/core/src/database/schema.ts`, `packages/jobs/src/server/schema.ts`,
`apps/web/src/server/db/schema.ts`); migrations are generated SQL in
`apps/web/drizzle/`, applied automatically by the Node server at boot and by
the Worker on its first request. See [Database migrations](./guides/database-migrations.md).

## Background jobs

No broker: the `jobs` table is the queue. The Node entry starts a poller
(`startWorkers()`); on Workers the cron trigger runs one tick per minute.
Tuning lives in `config.jobs` ([Config](./reference/config.md)); the API and handler model
in [Background jobs](./features/jobs.md).

## Verify the stack

```bash
BASE=http://localhost:3000   # https://groot.localhost under pnpm dev:portless
EMAIL=you@example.com        # the account you created at /setup
PASSWORD=                         # and the password you chose for it
curl $BASE/health
TOKEN=$(curl -s -X POST $BASE/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" | jq -r .data.token)
curl -H "Authorization: Bearer $TOKEN" $BASE/api/v1/todos
curl -H "Authorization: Bearer $TOKEN" -X POST $BASE/api/v1/jobs \
  -H "Content-Type: application/json" -d '{"jobName":"todo-summary","data":{}}'
```

A `201` from the last call and a `completed` job a moment later on `/jobs` in
the UI confirm the API, database, job queue and JWT guard are all working.
