<div align="center">

# Groot

**A minimal Hono + React + Drizzle boilerplate on SQLite, for Node or Cloudflare Workers.**

One codebase, two runtimes: `node dist/server/bundle.js` on any box with a
disk, or `wrangler deploy` onto the Cloudflare free plan. No ORM client
generation, no queue broker, no YAML config, no env loader.

<p>
  <img src="https://img.shields.io/badge/TypeScript-7-blue?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node-24-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node" />
  <img src="https://img.shields.io/badge/Hono-5-E36002?style=flat-square&logo=hono&logoColor=white" alt="Hono" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Drizzle-ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/pnpm-F69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm" />
</p>

</div>

---

groot ships JWT + passkey auth, a table-backed job queue with a dashboard,
file storage, a key-value store, AI inference and a UI kit, with as little
machinery as possible.

## Quick start

```bash
pnpm install
pnpm dev          # migrates + seeds SQLite, starts Hono + Vite (HMR) on one port
```

On a fresh database, `/login` sends you to `/setup` to create your first
account. No `.env` is needed: every variable has a development default, and
unset development secrets are generated randomly per process (see
[`.env.example`](./.env.example)).

The app runs at `http://localhost:3000`. For a named HTTPS URL
(`https://groot.localhost`), see the optional [Portless & HTTPS](./docs/guides/portless-https.md) guide.

→ **[Quick start](./docs/quick-start.md)** • **[Setup guide](./docs/setup-guide.md)**

## Tech stack

| Layer   | Technology                                                                                   |
| ------- | -------------------------------------------------------------------------------------------- |
| Server  | Hono 5, TypeScript, Drizzle ORM on SQLite (better-sqlite3 on Node, D1 on Workers), Zod, jose |
| Client  | React 19, Vite+, React Router 7, React Query, Zustand, Tailwind v4                           |
| Auth    | JWT (httpOnly cookie or bearer) + passkeys (WebAuthn); PBKDF2-SHA256 passwords               |
| Jobs    | The `jobs` table is the queue: Node poller or Workers cron trigger, dashboard UI             |
| Storage | `StorageAdapter` contract: local filesystem on Node, R2 bucket on Workers (S3 = one file)    |
| AI      | [`@earendil-works/pi-ai`](https://github.com/earendil-works/pi)                              |
| Tooling | Vite+ (Oxlint, Oxfmt), Vitest, Playwright, wrangler, pnpm                                    |

## How it works

```
Request → createApp()                    packages/core/src/app.ts
            ├─ request context + log line, CORS, 1 MB JSON limit, /health, /ready
            ├─ features listed in apps/web/src/server/app.ts, each behind the guard its `access` names
            ├─ contract: parses the request → handler → service → parses the answer
            └─ service → Drizzle query builder → SQLite
          thrown error → { success: false, error: { code, message, details } }

Jobs      defineJob(name, schema, handler).enqueue(data) → row in `jobs`
          runTick(): due schedules → recover stuck → claim batch → run → retry | complete
          Node: startWorkers() polls every 5 s · Workers: cron trigger `* * * * *`
          enqueue() also runs an inline tick (via ctx.waitUntil on Workers)
```

### Workspace layout

A pnpm workspace. `packages/` is boilerplate (synced to child projects);
`apps/` is app-owned (not synced).

```
apps/web/                      # App-owned — NOT synced
  src/client/                  # React app (App.tsx, pages/)
  src/server/
    app.ts                     # the app's features; startWebApp(): the boot sequence
    config.ts                  # defineConfig() overrides
    entry.node.ts              # Node runtime: better-sqlite3, uploads on local disk, job poller
    entry.worker.ts            # Cloudflare Workers runtime: D1, R2, cron
    db/schema.ts               # app tables; re-exports core + jobs tables (drizzle-kit entry)
    db/node.ts                 # openDatabase(): better-sqlite3 + the migrations folder
    api/<feature>/             # <feature>.feature.ts, .service.ts, .schema.ts (+ .jobs.ts, .mcp.ts)
  drizzle/                     # generated SQL migrations (+ meta/)

packages/                      # Boilerplate — always synced
  ui/      @groot/ui           # shadcn-style primitives
  shell/   @groot/shell        # client infra (Layout, apiClient, stores, hooks)
  core/    @groot/core         # app factory, env/config, database, auth, storage, kv, logger
  jobs/    @groot/jobs         # queue + tick + dashboard (server/ + client/)
  ai/      @groot/ai           # LLM client
```

**Dependency rule:** `packages/` never imports from `apps/`.

## Deploy

| Target                          | How                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Node (Coolify, Railway, any VM) | `pnpm build` → `pnpm start`. SQLite file on a persistent volume, one replica. [Guide](./docs/guides/deploy.md)                                  |
| Cloudflare Workers (free plan)  | `pnpm deploy:worker` (migrations run on first request). D1 + R2 + Static Assets + one cron trigger. [Guide](./docs/guides/deploy-cloudflare.md) |

## Scripts

| Command                                            | What it does                                                          |
| -------------------------------------------------- | --------------------------------------------------------------------- |
| `pnpm dev`                                         | Dev server: Hono + Vite HMR on one port (SQLite file in `data/`)      |
| `pnpm dev:worker`                                  | Same app in workerd with a local D1 and R2                            |
| `pnpm build`                                       | Vite client → `dist/client`, esbuild server → `dist/server/bundle.js` |
| `pnpm start`                                       | Run the production bundle (applies migrations on boot)                |
| `pnpm check`                                       | Lint + format (Vite+)                                                 |
| `pnpm test` · `pnpm test:client` · `pnpm test:e2e` | Server tests (in-memory SQLite) · client tests · Playwright           |
| `pnpm db:generate`                                 | Generate a migration from the Drizzle schema                          |
| `pnpm db:migrate` · `pnpm db:migrate:worker`       | Apply migrations locally · to D1 ahead of a deploy (optional)         |
| `pnpm db:studio`                                   | Browse the local database in Drizzle Studio                           |

## Documentation

| Topic                | Document                                                                               |
| -------------------- | -------------------------------------------------------------------------------------- |
| Quick start          | [`docs/quick-start.md`](./docs/quick-start.md)                                         |
| Setup & env vars     | [`docs/setup-guide.md`](./docs/setup-guide.md)                                         |
| Architecture         | [`docs/guides/architecture.md`](./docs/guides/architecture.md)                         |
| Development workflow | [`docs/guides/development.md`](./docs/guides/development.md)                           |
| Database migrations  | [`docs/guides/database-migrations.md`](./docs/guides/database-migrations.md)           |
| Testing              | [`docs/guides/testing.md`](./docs/guides/testing.md)                                   |
| Deploy on Node       | [`docs/guides/deploy.md`](./docs/guides/deploy.md)                                     |
| Deploy on Cloudflare | [`docs/guides/deploy-cloudflare.md`](./docs/guides/deploy-cloudflare.md)               |
| Configuration        | [`docs/reference/config.md`](./docs/reference/config.md)                               |
| Background jobs      | [`docs/features/jobs.md`](./docs/features/jobs.md)                                     |
| File storage         | [`docs/features/storage.md`](./docs/features/storage.md)                               |
| Passkey auth         | [`docs/features/passkey-authentication.md`](./docs/features/passkey-authentication.md) |
| AI inference         | [`docs/features/ai-inference.md`](./docs/features/ai-inference.md)                     |
| API request recipes  | [`docs/reference/api-requests.md`](./docs/reference/api-requests.md)                   |
| All docs             | [`docs/README.md`](./docs/README.md)                                                   |

## License

MIT
