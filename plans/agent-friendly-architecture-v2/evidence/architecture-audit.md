# Architecture audit — grounded at ecf8399

## Overview / evidence contract

This is a synced **kit plus example app**, not an app-only monorepo. The consumer set extends beyond this checkout (`AGENTS.md:13-16`; `9e5602a` commit body; `.taste/architecture/taste.md:3-4`). All line references below are at `ecf8399`, unless a SHA precedes them. No source edits were made in the main checkout.

Read first, in full: `docs/guides/architecture.md`, `AGENTS.md`, `docs/adr/README.md`, ADRs 0001–0003. The guide is useful but not authoritative where code disagrees: it still describes core AI routes, `DATABASE_ENGINE`, and controller examples despite the separate `@groot/ai` and URL-selected engine (`d358162`, `5aa8c9f`; guide lines 10, 214, 252).

## Key concepts / current module map

Arrows below mean **imports / depends on**, not the prose ordering in AGENTS.

```text
apps/web client ──→ shell ──→ ui
        │             │
        └──→ jobs/client ──→ shell, ui
apps/web server ──→ jobs/server ──→ core
        └──────────────────────→ core
ai ──→ provider SDKs + zod       (no @groot package dependency)
core ──→ Prisma-generated client, drivers, external infrastructure

app-owned schema.{sqlite,postgres}.prisma
        ──prisma generate──→ core/generated/prisma  [build input, not an import]
```

- **core**: reusable server features (auth/passkey/settings/storage/notifications), Express assembly/middleware, env/YAML config, logger, KV, database. Feature services query Prisma directly; deliberately no model/repository wrapper layer (`86c1657`, guide server layers). Public surface is every source path: `packages/core/package.json:6-8`.
- **ui**: Radix/shadcn primitives, form wiring, confirmations/toasts, typography and DLS composites. Browser-only; no app/business dependency. Root barrel plus every source path exported (`packages/ui/package.json:6-9`; `src/index.ts:19-55`). Tooltip is a public subpath, not in the current barrel; a contract scan must cover both.
- **shell**: React Router layouts, auth Zustand state, Axios transport, generic settings/storage/login pages, CodeMirror, shared formatting. Depends on ui; app navigation remains customizable props but defaults still name Todos/Jobs/Storage (`Layout.tsx:36,55-81`). Wildcard source exports.
- **jobs**: a vertical with explicit client/server entrypoints but wildcard internals on each side. Server queue adapters + workers/logger + HTTP routes; client dashboard + transport. Runtime server depends on core, runtime client on shell/ui. `package.json` places all of these dependencies together. `src/server/index.ts:1-12` re-exports nearly everything.
- **ai**: isolated LLM adapter with completion, streaming, structured output, embeddings and model helpers; no env/global bootstrap coupling required by its own imports (`src/client.ts:1-27,41-70`; `src/index.ts:1-11`). Public SDK model/context/tool types leak deliberately through `src/types.ts`; retain direct-provider capability where child users need it, not a speculative universal AI abstraction.
- **apps/web**: owns client routes, todo pages/services/jobs, HTTP registration and server composition, Prisma schemas/migrations/seed; source is not synced (`.groot/lib/patterns.ts:107-122`). `apps/web/package.json` declares workspace consumers. Root owns bundling, toolchain, env schema and deployment scripts.

Observed import census (not a complete resolved graph): core→core 73; jobs→core 23, jobs→shell 13, jobs→ui 56; shell→ui 51. Current source search found **one** Prisma construction, at `core/src/database/client.ts:60`, and no demonstrated packages→apps source import. Treat a future import guard as prevention, not as a proven repeated violation.

## How it works (runtime paths)

### Request / browser data path

`apps/web/src/server/index.ts:25-48` configures the root logger, calls `createServer`, registers job handlers and routes, then SPA fallback and final error handlers. Public auth/passkey routes precede one JWT-protected router (`routes.ts:24-36`). Feature routes use `createRouter`, parseBody/Query/Params and service calls; services own domain behavior and query Prisma. `handle` envelopes returned data, maps null/undefined to 204, preserves already-sent downloads/streams, and forwards errors (`core/src/middlewares/route-handler.middleware.ts:14-35`).

The helper's interface is not honest about its mechanism: `EnhancedRouter` replaces method signatures with `any[]` and guesses whether a handler should be wrapped from `Function.length <= 2` (`core/src/utils/router.utils.ts:13-19,32-50`). Middleware vs value-handler ownership is a hidden convention, not a typed choice.

Browser `App.tsx:14-44` runs auth probing and composes BrowserRouter→NuqsAdapter→GrootUIProvider→protected Layout→pages. Query hooks use shell's Axios transport, which unwraps the separately hand-written server envelope. `apiClient` and auth store intentionally form a cycle; request-generation stamps prevent stale 401s clearing a new session (`shell/src/lib/api.ts:31-39,53-79`; `store/auth.ts:11-12`). The public Axios instance and generic `<T>` response assertions let callers bypass the policy (`api.ts:42,83-116`).

### Jobs / startup path

App separately registers handlers, initializes the adapter, then starts workers (`server/index.ts:38-39,60-64`). Worker startup reads global handler maps, gets the queue singleton, creates queues, installs handlers; all of these calls must happen in order (`jobs/src/server/worker.ts:8-25,44-59`). `getJobQueue()` throws before initialization; `initJobQueue()` publishes the adapter **before** awaiting start (`client.ts:8-24`), so a failed start leaves a potentially unready value installed. This is an observed design hazard, not a counted incident.

Adapters share one interface for delivery, scheduling, querying and actions (`adapter.ts:89-135`). Honker owns ack/retry/scheduler details; pg-boss supplies different metadata/state semantics. Honker's scheduler must be explicitly started (`honker-adapter.ts:205-224`; missed in `6f36cc9^`). Pino console verbosity and durable dashboard history are different policies (`478de48`); centralizing both in one root log-level gate lost production records.

### Database / build path

`.env.schema`→Varlock ENV→`database/engine.ts` infers sqlite/postgres **from DATABASE_URL**, frozen at module load. Prisma config picks schema/migrations (`prisma.config.ts:10-32`). Generate writes one engine-specific client to `core/generated/prisma`; the sole runtime constructor chooses its driver and caches in development (`database/client.ts:33-88`). Engine changes require regenerate, but **DATABASE_ENGINE no longer selects anything** after `5aa8c9f`. AGENTS lines 20–22 and test scripts `package.json:29-31` are stale: `pnpm test:all` varies an ignored knob, whereas CI really varies DATABASE_URL (`.github/workflows/test.yml:51-59`).

Both app schemas duplicate domain models. SQLite additionally records Keyv and nine ignored Honker models; parity strips ignored models (`tests/server/prisma/schema-parity.test.ts:42-70`), so parity cannot prove migration ownership. P4 shows that four parity tests pass while Honker creates nine untracked tables and five indexes.

Build generates Prisma, runs Vite client build, then esbuild server build (`package.json:21`). esbuild bundles workspace source but externalizes root dependencies plus a hand-maintained native/dev list (`scripts/build.mjs:8-11,93-129`). Runtime resolution starts at root `dist/`, not each workspace node_modules: package-local declarations are insufficient (`6e69daa`). Engine assertion scans the emitted client provider (`scripts/build.mjs:32-55`); it cannot validate a different DATABASE_URL supplied only after deployment.

### Config / synchronization

Varlock is loaded at module import, with `.env.schema` controlling conditional requirements and secret masking. A second Zod config schema validates YAML after defaults/environment/local merge and `{{ env.NAME }}` interpolation; interpolation reads `process.env`, not schema-key-checked ENV (`config.loader.ts:22-79,99-106`). `config.example.yml` syncs; active config.yml is child-owned. Build/install imports Prisma config, which loads ENV: secrets/schema validity can therefore affect dependency install before application boot (`47f2b7a`).

Sync has already consolidated its three command paths around `.groot/lib/patterns.ts:1-5`. The persistent `.groot/boilerplate-sync.json:6-11` is **last-sync state plus additional exclusions**, not the default file manifest. Defaults are SYNC/SKIP/IMMUTABLE/FORCE_MERGE lists (`patterns.ts:15-138`). Root-supplied description calling the JSON the hand-synced manifest is corrected here by reading both files.

The list itself still encodes obsolete layout: `tests/server/core/**` and `shared/**` sync, but current `tests/server/server/**`, `api/jobs/**`, `prisma/**` fall through to `drift`. Live `categorizeFile(path,[])` proved this for worker/parity tests (`sync-classification.log`). Therefore a kit bug fix can sync **without its regression check**. Source/test ownership should be co-located or generated from package metadata, not inferred from old directory names.

## Where a one-file agent goes wrong

| Looks locally correct | Whole-repo failure / current evidence |
|---|---|
| Root tsc/build is green | Browser code is outside root include (`tsconfig.json:18-24`, CI `test.yml:82-83`). Current wrong jobs re-export and missing `cn` survive; P2 catches both. Standalone jobs client config also lacks self aliases (`.../client/tsconfig.json:6-10`). |
| Delete an export with zero importers | Consumers live in child repos. `f191f76` removed four UI primitives, logger and storage capabilities; `9e5602a` restored on actual child demand. P1 compiles a downstream consumer, not in-repo reachability. |
| Export map limits imports | Every package has `./*`; root/client tsconfig and Vite/esbuild aliases resolve straight to src, bypassing future export-map privacy unless migrated together. |
| Change the database engine env flag | Engine now comes from URL. Stale scripts/docs keep offering a second, nonfunctional path. Generated schema provider remains another state to coordinate. |
| Edit a Prisma model / start a queue | Two model files, two migration histories, ignored runtime tables; declaration parity misses runtime drift (P4). Schema changes must still go through Prisma, not a generator emitting SQL. |
| Lazily load a heavy dependency | Synchronous storage Proxy and eager Sentry hooks assume different startup guarantees (`57b8548`, `fca6048`). No single ready-runtime contract. |
| Add a job type / app page | Registration functions, client routes, shell nav/command defaults, server auth mount, query validation and tests are separate lists. Some lists have intentionally different visibility; don't auto-register all routes from one undifferentiated manifest. |
| Add an env interpolation/default | Schema declaration, public/secret classification, YAML schema, example/live YAML and generated env types must agree (`99e2970`→`4ba946e`, `3f4c82c`, `e23d70e`). |
| Change row markup to fix checkbox navigation | Valid HTML, whole-row navigation, keyboard/AT behavior, text selection, actions z-index, desktop/mobile and cleanup locators are distributed across a large component and E2E script (`c650d93`…`9fae663`). |
| Add a synced file/test | File ownership is manual, separate from package layout; paths can be neither sync nor skip (live classification proof above). |
| Add DLS source dir | `scripts/check-design-tokens.ts:34-39` and workflow push/PR path filters must be updated separately. Rules name fixes, but CI may never schedule them if the list drifts. |

## Interface-depth assessment

| Surface | Complexity hidden / complexity leaked | Direction |
|---|---|---|
| `createRouter` + handle | Useful envelope/error policy; but mutable Express + arity heuristic leaks which handler shapes are safe | Explicit typed value route vs middleware registration, no new controller/service/model stack |
| `@groot/core/database` | Hides driver selection/pooling, but exports generated Prisma types and eager side effects; app schema lives elsewhere | Keep direct Prisma for services; public singleton and deliberate shared DTOs, private constructor/driver modules |
| jobs/server barrel + subpaths | Adapter hides two engines, but caller learns registration/init/workers/queue internals and 19-field pg-boss-shaped rows | Ready Jobs capability + narrow browser-neutral contracts; adapter remains private except explicit extension/testing seam |
| storage `files`/`getFiles`/`filesPromise` | Same resource through three APIs with different readiness rules, Proxy lies as Files | One async storage operation surface; lifecycle owner owns warmup, no synchronous-before-ready call |
| settings + KV | Raw SQL reading Keyv envelope bypasses KV owner (`app-settings.service.ts:37-53`); optimization introduced wrong envelope (`db55e89`→`b1b9499`) | Namespace iteration belongs to KV, returns parsed domain data; don't expose wire envelopes |
| shell API/auth | Hides cookie/envelope/401 policy, exposes Axios + unrestricted generics; authentication cycle must be remembered | One session/transport owner, response-schema parse at HTTP boundary; do not duplicate auth state |
| ui DLS | Typography/composites + actionable token check hide real conventions; default barrel prose still mentions old `@/ui` path (`index.ts:4-6`) | Preserve stack per ADR 0003; put interaction semantics in a tested primitive, not more page CSS rules |
| AI client | Simple complete/stream/generateObject hides real provider glue, but SDK types/raw model access widen compatibility obligations | Keep capability-rich facade where consumed; don't replace it merely to get a perfectly closed interface |

## Why this shape exists / constraints to preserve

**Observed history, not guessed intent:** `b8a377d` workspace split separated synced kit from app; `0473401`/`5687e2c` jobs extraction also broke a database→logger→job-stream→database cycle; `86c1657` flattened feature layers; `9e5602a` restored real downstream APIs; `5aa8c9f` removed dual engine configuration; `4b8c990` deliberately modeled SQLite infrastructure exceptions. ADR 0003 says Kumo never landed: reverting a failed spike's **decision** is not a second code revert. Only `57b8548` is an explicit code revert in reachable history.

- Preserve: kit/app separation; direct-service Prisma access; dual engines; child-owned app schema/config; existing UI stack + conventions gate; durable job history independent of console noise; eager instrumentation requirements.
- Change: graph coverage, importability, lifecycle readiness and duplicated build/test/schema ownership.
- Avoid: local-only dead export pruning, repository-wrapper boilerplate, money-domain abstractions from finance, giant application manifests containing framework internals.
- Risk: cutting export surfaces without migrated child usage would repeat the September incident; app-owned schemas must not become synced shared business state.

Source coverage: git log/diffs/blame; all local architecture/ADR/rule docs; actual PR #111 fetched via `gh pr view ... -R AshikNesin/groot` and inline comments API (8 review records, 17 inline comments, artifacts retained). Other ticket/chat/observability/analytics records were not searched: no relevant service was supplied; available MCPs are finance/upsy, not established groot design-history sources. Do not infer ownership intent from missing records. Root supplied Oct 15 child autopilot context is not independently validated here; transfer recommendations in plan-input distinguish it from reproduced groot evidence.

## Candidate target architectures and synthesis

See plan-input.md for the final comparison, red-flag screen, usage-first module/type sketch and dependency-ordered moves. Grounding above constrains both candidates: neither may collapse app business state into synced packages, restore all deleted aliases, or add generic repository layers.
