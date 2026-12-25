# Quick start

Get the app running, sign in, and add your first feature.

## What's in the box

| Area  | Capabilities                                                                           |
| ----- | -------------------------------------------------------------------------------------- |
| Auth  | JWT login (httpOnly cookie or bearer), passkeys/WebAuthn, admin user management        |
| API   | Hono routers, Zod-validated parsing helpers, `{ success, data }` envelope, Boom errors |
| Jobs  | Table-backed queue with retries, cron schedules, logs and a dashboard                  |
| Data  | Drizzle ORM on SQLite (better-sqlite3 on Node, D1 on Workers), `kv` table              |
| Files | Storage adapter: local disk on Node, R2 bucket on Workers                              |
| AI    | Unified LLM API with Zod structured output (`@groot/ai`)                               |
| Infra | JSON logger with request context, Sentry seam, rate limiting, health probes            |
| UI    | Base UI + Tailwind component kit, layout shell, API client                             |

## 1. Install and run

```bash
pnpm install
pnpm dev
```

`pnpm dev` creates `data/dev.db`, applies migrations, seeds three todos, then
starts the Node server with Vite in middleware mode (HMR on the same port).
Nothing to configure: every environment variable has a development default,
and unset development secrets are generated randomly per process. Copy
`.env.example` to `.env` only when you want to override something or keep the
same development secrets across restarts.

The app is served at **`http://localhost:3000`**. If you want a named HTTPS
URL such as `https://groot.localhost`, `pnpm dev:portless` runs it through
portless instead (optional, see [Portless & HTTPS](./guides/portless-https.md)).

Optional: `pnpm groot:setup` renames the app (package name, `app.name`,
Worker name, `RP_NAME`).

## 2. Sign in

No account is seeded. On a fresh database the app redirects to `/setup`; choose
your email and password there, and the first account becomes an admin. Set
`JWT_SECRET_KEY` and `ADMIN_AUTH_KEY` in `.env` if you want development
sessions and admin API keys that survive a restart.

To create another user, set `ADMIN_AUTH_KEY` in `.env`, then call the admin
endpoint with that key:

```bash
curl -X POST http://localhost:3000/api/v1/auth/users \
  -H "Content-Type: application/json" \
  -H "X-Admin-Auth-Key: $ADMIN_AUTH_KEY" \
  -d '{"email":"you@example.com","password":"a-long-password"}'
```

More recipes in [API requests](./reference/api-requests.md).

## 3. Add a feature

A feature is a folder under `apps/web/src/server/api/<feature>/` with a Zod
schema, a service and a Hono router, plus a table in the app schema. The
[todo feature](./features/todos.md) is the one to copy, and
[Adding a feature end to end](./guides/development.md#adding-a-feature-end-to-end)
lists the steps.

## 4. Call it from the client

[`useTodos.ts`](../apps/web/src/client/pages/todo/hooks/useTodos.ts) shows the
calls. `contractClient(todosContract)` gives one typed function per endpoint of
the [contract](./features/todos.md#the-contract) the server answers. They send
through `apiClient`, a thin `fetch` client: it prefixes `/api/v1`, sends the
session cookie, unwraps `data` and throws an `ApiError` on failure. A 401 is
reported to the session store, which signs the user out. See [Client](./features/client.md).

## Commands

Every `pnpm` script is listed in
[Development workflow](./guides/development.md#commands).

## Production checklist

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET_KEY` (≥ 32 chars) and `ADMIN_AUTH_KEY` set to random values — in production the server will not start without them
- [ ] `ORIGIN` set to your public origin (required in production; passkeys use it, and `RP_ID` defaults to its hostname)
- [ ] Node: a persistent volume at `/data` (the production default is `file:/data/prod.db`) or `DATABASE_URL` pointing at one, and one replica — or deploy to [Cloudflare Workers](./guides/deploy-cloudflare.md)
- [ ] `CORS_ALLOWED_ORIGINS` set if the API is called from another origin
- [ ] `SENTRY_DSN` (optional)
- [ ] `pnpm build` and `pnpm test` pass

→ Next: [Deploy on Node](./guides/deploy.md) or [Deploy on Cloudflare](./guides/deploy-cloudflare.md).
