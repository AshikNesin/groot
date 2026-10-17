# Candidate A — incremental, sealed, readiness-first
*Target sketch, not implementation. Names/signatures below are proposed; evidence is the supplied audit at `ecf8399`.*

## Usage first
```text
App composition (conceptual):
  boot(appConfig, appRoutes, jobDefinitions) → Promise<RunningApp>
  RunningApp = { server: ReadyServer; close(): Promise<void> }

  appRoutes uses:
    valueRoute(method, path, requestSchema, handler)   // envelope/error policy
    middleware(expressMiddleware)                    // explicit Express semantics

  jobDefinitions supplies app-owned handlers to:
    startJobs(definitions, options) → Promise<ReadyJobs>
    ReadyJobs = { enqueue(...); query(...); close(): Promise<void> }

  app services → public database capability → generated Prisma client
  browser hooks → session.request(route, input, responseSchema)
  storage callers → one asynchronous operation surface
```
`boot` is app-local composition, not a new synced application framework.
Exact exported signatures require downstream compatibility review before adoption.
Explicit routing replaces arity guessing, not the existing service/Prisma design.
[Evidence: router.utils.ts:13–50; `86c1657`; downstream contract P1.]

## Ownership and dependency map
| Owner | Target responsibility |
|---|---|
| apps/web | Schemas, migrations, seed, routes, navigation, business services and job handlers; root boot/shutdown orchestration. |
| core | Existing server features, configuration, database/driver construction, KV and storage resource lifecycles. |
| jobs/server | Queue adapter, handler installation, scheduler/workers and their coordinated teardown; publishes only ready capabilities. |
| shell | One browser session/transport owner; generic layouts/pages, never app navigation policy. |
| ui | Existing primitives, DLS conventions and tested interaction semantics. |
| ai | Existing provider facade and deliberate direct-provider capability. |
| Root tooling | Build/runtime closure, engine checks, complete typechecking and derived ownership-based checks. |
[Evidence: supplied module map; `.groot/lib/patterns.ts:107–122`; ADR 0003.]

Preserve dependencies: jobs/server→core; jobs/client→shell/ui; shell→ui; ai→provider SDKs.
Do not introduce core→jobs, packages→apps, repositories or a universal provider abstraction.
App owns orchestration; each child capability exclusively owns its resources.
Job startup becomes one readiness boundary: no published queue until adapter, scheduler and workers are ready.
Failure unwinds acquired resources; root shutdown invokes each owner once.
Keep required instrumentation eager; keep durable job history independent of console verbosity.
[Evidence: client.ts:8–24; worker.ts:8–59; honker-adapter.ts:205–224; `fca6048`, `478de48`.]

## Sealing and interface depth
- Replace wildcard exports incrementally with reviewed public entrypoints and explicit extension/testing seams.
- Migrate TypeScript, Vite and esbuild source aliases together; export maps alone cannot seal internals.
- Preserve downstream-used APIs, including public subpaths absent from barrels; use compatibility adapters temporarily.
- Database remains direct Prisma access: hide constructor/drivers, not the app’s domain model.
- Jobs hides startup ordering and adapter metadata behind browser-neutral contracts; avoid copying its entire barrel.
- Transport owns envelope parsing and stale-401 policy; response schemas validate boundaries without duplicating auth state.
- KV owns namespace iteration and envelope decoding; settings consumes parsed values.
- Storage exposes one asynchronous access policy; remove competing readiness mechanisms only after migration.
- UI interaction primitives should hide coordinated accessibility/navigation behavior, not merely rename markup.
[Evidence: wildcard package exports/aliases; P1; shell api.ts:31–116; app-settings.service.ts:37–53; storage assessment.]

## Derive checks and configuration, not another broad layer
- Derive engine selection from DATABASE_URL everywhere; verify generated provider against deployment configuration before serving.
- Keep app schemas and migration histories app-owned; schema changes continue through Prisma.
- Select infrastructure ownership explicitly: app Prisma migrations own required SQLite table/index changes;
  jobs startup must not silently become a second schema writer.
- Establish a supported Honker integration/migration path before enforcing that boundary; compatibility is not demonstrated.
- Test fresh and upgraded SQLite databases before/after queue startup; include ignored tables and indexes, not just model parity.
- Derive runtime externals/production dependencies from declared build policy; retain only explicit, tested native exceptions.
- Validate the emitted `dist/` artifact from its real root resolution location, without workspace dependency assistance.
- Extend existing sync patterns with package/test ownership metadata; derive coverage and reject unclassified kit regressions.
- Preserve `.groot/boilerplate-sync.json` as last-sync state/exclusions, not a replacement manifest.
- Derive DLS checker inputs and CI scheduling from the same ownership inputs.
- Keep env and YAML concerns distinct; validate interpolation keys and derive overlapping declarations/examples where possible.
- App route descriptors may derive navigation/commands only with explicit visibility/auth metadata, not automatic universal registration.
[Evidence: `5aa8c9f`; build.mjs:32–55,93–129; `6e69daa`; P4; sync-classification.log; config.loader.ts.]

## Ranked first moves and acceptance gates
1. **Complete typecheck coverage.** Fix reproduced jobs re-export/missing `cn` failures and client aliases;
   gate browser, server and public consumers. Root green is insufficient. [P2; tsconfig.json:18–24.]
2. **Establish API compatibility baseline before sealing.** Compile downstream contracts across barrels/subpaths;
   prohibit local-only dead-export pruning; migrate consumers before removal. [P1; `f191f76`→`9e5602a`.]
3. **Close the deployed runtime.** Reproduce root-dist dependency resolution for both URL-selected engines;
   gate boot failure cleanup/readiness and provider mismatch before serving. [`6e69daa`; build/client evidence above.]
4. **Resolve SQLite migration ownership before changing queue boot.** Inventory and reconcile the nine Honker tables
   and five indexes, then enforce fresh/upgrade/startup drift tests. Four parity passes are not acceptance. [P4.]
After these gates, narrow exports and consolidate routing/transport/storage incrementally; sync each regression check with its fix.

## Red-flag screen
- **Shallow module / pass-through:** reject new barrels or wrappers that merely forward existing calls.
- **Information leakage / importable internals:** private drivers, adapters and wire envelopes; resolver enforcement accompanies exports.
- **Temporal decomposition:** callers receive ready capabilities, not register/init/start recipes.
- **Split ownership:** app coordinates; resource owners close resources; Prisma migrations own SQLite schema changes.
- **Two ways:** one URL engine selector, one transport/session policy, one async storage policy; compatibility bridges are transitional.
- **Hand-synced lists:** derive checks from existing ownership/configuration inputs; preserve intentional visibility distinctions.
- **Over-centralization:** no giant app manifest, synced business schemas, repository layer or replacement UI/AI architecture.