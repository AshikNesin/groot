# Deploying with Railpack

How to deploy groot using [Railpack](https://railpack.com) — the build pack
used by Coolify (≥ 4.3.1, beta) and Railway. Railpack analyzes the repo and
generates the build plan automatically; no config file is required.

## Zero-config detection

Running `railpack info` against the repo yields:

```
↳ Detected Node
↳ Using pnpm package manager
↳ Found workspace with 7 packages
↳ Found web command in Procfile

Packages
  node  │  24.x      │ package.json > engines > node
  pnpm  │  10.32.1   │ package.json > packageManager

Steps
  install │ pnpm add -g node-gyp
          │ pnpm install --frozen-lockfile --prefer-offline
  build   │ pnpm run build

Deploy
  pnpm run postinstall && pnpm start
```

| Signal            | Source                                                 |
| ----------------- | ------------------------------------------------------ |
| Runtime + version | `package.json` → `engines.node` (24.x)                 |
| Package manager   | `package.json` → `packageManager` (pnpm@10.x)          |
| Install           | lockfile (`pnpm install --frozen-lockfile`)            |
| Build             | `package.json` → `scripts.build`                       |
| Start             | `Procfile` → `web: pnpm run postinstall && pnpm start` |

## Optional: explicit `railpack.json`

Railpack reads an optional `railpack.json` to override the detected plan.
The minimum useful one pins the start command (Procfile already provides
it — this file is mainly a hook for future customisation):

```json
{
  "$schema": "https://schema.railpack.com",
  "deploy": {
    "startCommand": "pnpm run postinstall && pnpm start",
    "aptPackages": ["libsqlite3-0"]
  }
}
```

`aptPackages` installs packages into the **final runtime image**. honker's
prebuilt native binding (`honker-node-linux-x64-gnu`) dynamically links
`libsqlite3.so.0`, which the slim railpack runtime (Debian 12) omits —
without this the app crashes at boot with `ERR_DLOPEN_FAILED` /
`Cannot find native binding`. (`better-sqlite3` and the `sqlite3` KV driver
bundle their own SQLite, so they need nothing.)

## What happens on deploy

1. **Build** — Railpack provisions Node 24 + pnpm via mise, runs
   `pnpm install --frozen-lockfile`, then `pnpm run build`
   (Prisma generate → Vite client build → esbuild server bundle).
2. **Start** — `pnpm run postinstall && pnpm start`:
   - `postinstall` regenerates the Prisma client for the deployed engine.
   - `prestart` (runs automatically before `start`) executes
     `prisma migrate deploy` — migrations apply on every deploy.
   - `start` boots `dist/bundle.js` with `NODE_ENV=production`.
3. Health — the app exposes `/health` (no auth). Point your platform's
   healthcheck at it.

## Coolify (≥ 4.3.1)

1. **+ New Resource → Application** → pick your Git repo.
2. **Build Pack → Railpack** (beta). Everything else is auto-detected.
3. **Persistent Storage** — add a volume mounted at `/app/data` if you use
   the default SQLite engine — the database is a file and must survive
   restarts. Set:

   ```
   DATABASE_URL=file:/app/data/groot.db   # or any path under the mount
   ```

   > Without a volume the SQLite file is lost on every redeploy.
   >
   > **Coolify + SQLite:** set **Container naming** to **Consistent name (no
   > rolling updates)**. Rolling updates briefly run two app processes against
   > the same SQLite file.

4. **Environment variables** (Environment tab). In production varlock
   requires real values (dev placeholders are rejected):

   | Variable                       | Value                                                               |
   | ------------------------------ | ------------------------------------------------------------------- |
   | `NODE_ENV`                     | `production`                                                        |
   | `DATABASE_URL`                 | `file:/app/data/groot.db` (SQLite) or `postgresql://…`              |
   | `JWT_SECRET_KEY`               | random string, min 32 chars                                         |
   | `ADMIN_AUTH_KEY`               | random string (admin-only routes, `X-Admin-Auth-Key`)               |
   | `RP_NAME` / `RP_ID` / `ORIGIN` | passkey relying-party name, domain, and full origin                 |
   | `STORAGE_DRIVER`               | `local` (default — no AWS vars needed) or `s3`                      |
   | `AWS_*`                        | only required when `STORAGE_DRIVER=s3` (enforced by env validation) |

5. **Deploy.** Migrations run, the job queue boots (honker on SQLite /
   pg-boss on Postgres), and the app serves once healthy.

## Notes

- **Env vars must be present at BUILD time too.** The install step runs
  `postinstall` → `prisma generate`, which loads `prisma.config.ts` →
  `varlock/env` — i.e. the full env schema is validated during `pnpm install`,
  before your app ever boots. A missing `@required=forEnv(production)` or
  conditional var (e.g. `AWS_REGION` when `STORAGE_DRIVER=s3`) fails the BUILD
  with a lifecycle error, not a runtime one. Set the complete production env
  (table above) on the platform **before** the first deploy.
- **Heroku note:** the `heroku/nodejs` buildpack exports
  `NPM_CONFIG_LOGLEVEL=error`, and pnpm at that level suppresses all lifecycle
  script output — a failing `postinstall`/`build` shows only
  ` ELIFECYCLE Command failed with exit code 1.` Set the config var
  `NPM_CONFIG_LOGLEVEL=notice` to unmask the real error (the buildpack honors
  an existing value), then remove it once fixed.
- **Single replica only** for SQLite: honker + better-sqlite3 assume one
  process per database file. Scale horizontally only on Postgres.
- **Port** — the platform injects `PORT`; the server listens on it. Don't set it.
- **Domain** — attach your domain and make sure `RP_ID` / `ORIGIN` / CORS
  origins match it.
- **Postgres instead of SQLite** — attach a Postgres service and reference
  its `DATABASE_URL`; the engine is inferred from the URL scheme
  (`postgresql://` → Postgres + pg-boss). No volume needed.
- **Cron jobs** — schedule via the API (`POST /api/v1/jobs/schedule`);
  schedules persist in the database, so they survive redeploys.

## Optional: pointer-compressed Node (`Dockerfile.caged`)

[V8 pointer compression](https://v8.dev/blog/pointer-compression) stores heap
pointers as 32-bit offsets, cutting JS heap usage roughly in half. It is a
Node **build-time** option, so there is no runtime flag for it — Platformatic
ships prebuilt binaries as the
[`platformatic/node-caged`](https://hub.docker.com/r/platformatic/node-caged)
image. `Dockerfile.caged` builds groot on that image. **Railpack stays the
default**; nothing changes unless you point your platform at this file.

Measured on groot (same Dockerfile, Postgres, idle → after 2,000 light
requests, after a forced GC):

| Runtime                | heapUsed       | RSS (node process) |
| ---------------------- | -------------- | ------------------ |
| `node:24-slim` (stock) | 39.2 → 40.7 MB | 168 → 202 MB       |
| `node-caged:26-slim`   | 27.5 → 28.7 MB | 129 → 139 MB       |

(Node 24 vs 26 also differ, so not all of the gap is pointer compression.)

**When to use it:** memory-bound deployments — small instances, many
replicas, or high per-request object churn — running on **Postgres**.

**Limitations:**

- **Postgres only.** `better-sqlite3` segfaults on the caged runtime (its
  prebuilt binary targets stock Node's object layout), so the default SQLite
  engine does not work. `pg`, `sqlite3` (N-API, KV driver), honker and
  `@sentry/profiling-node` load fine. The image generates the Prisma client
  for Postgres at build time.
- **Node 26.** The image is Node 26 while `engines.node` says 24.x; the
  Dockerfile installs with `engine-strict=false`. Run your tests on Node 26
  before switching.
- **4 GB heap cap** per isolate (main thread and each worker). Fine for
  typical web servers; not for single processes needing a larger heap.

**Build locally:**

```bash
docker build -f Dockerfile.caged -t groot-caged .
docker run -p 3000:3000 -e DATABASE_URL=postgresql://… -e JWT_SECRET_KEY=… \
  -e ADMIN_AUTH_KEY=… -e RP_NAME=… -e RP_ID=… -e ORIGIN=… groot-caged
```

**Coolify:** Application → **Build Pack → Dockerfile**, set **Dockerfile
Location** to `/Dockerfile.caged`, port 3000, and the same env vars as above
with a `postgresql://` `DATABASE_URL`.

**Railway:** set the service variable `RAILWAY_DOCKERFILE_PATH=Dockerfile.caged`
(or `build.builder = "DOCKERFILE"` + `build.dockerfilePath` in
`railway.json`).

To compare against stock Node with the same file:
`docker build -f Dockerfile.caged --build-arg NODE_IMAGE=node:24-slim .`
