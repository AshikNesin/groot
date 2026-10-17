## Candidate B — feature verticals + explicit runtime platform
**Design sketch only.** Names and signatures below are proposed, not existing APIs.
Evidence references refer to the supplied audit at `ecf8399`.

### Shape and dependency direction
- Replace the large core/shell boundary with feature ownership across server, browser and contracts.
- Proposed verticals: identity (auth/passkeys), settings, storage, notifications and jobs.
- Keep `@groot/ui` and `@groot/ai`; neither becomes a platform submodule.
- Add `@groot/platform`: runtime infrastructure and lifecycle, not app business composition.
- **The app supplies composition; the platform executes its lifecycle.**
- App → feature public entrypoints + platform + UI/AI.
- Feature server → platform capabilities; feature client → UI and browser-neutral contracts.
- Contracts → browser-safe validation/types only; never Prisma, Express, React or queue SDKs.
- Platform → infrastructure dependencies, not feature packages or app source.
- This differs structurally from renaming core/shell: each feature owns its HTTP-to-browser boundary.
- Basis: existing jobs vertical, isolated AI, direct-service Prisma, and app-owned routes/schema.

### Usage first — proposed pseudocode/type signatures, not implementation
```text
// App server: concrete assembly, not discovery or a plugin registry.
startApplication({
  config: appConfig,
  database: appDatabaseBinding,       // generated from app-owned Prisma schemas
  assemble: async runtime => {
    identity = await openIdentity(runtime)
    storage  = await openStorage(runtime)
    jobs     = await openJobs(runtime, { handlers: appJobHandlers })
    http     = createHttpBoundary(runtime)

    mountAppRoutes(http, { identity, storage, jobs, db: runtime.db })
    mountAppFallbackAndErrors(http)
    return { http }
  }
}) -> Promise<RunningApplication>

// Illustrative public contracts; exact naming/types require consumer review.
RunningApplication = { stop(): Promise<void> }
Runtime<AppDatabase> = { db: AppDatabase, logger, kv, lifecycle }
openJobs(runtime, { handlers }): Promise<ReadyJobs>
ReadyJobs = { enqueue(command), query(query), act(action) }
openStorage(runtime): Promise<ReadyStorage>
ReadyStorage = { upload(input), download(key), remove(key) }
HttpBoundary = {
  middleware(path, middleware),
  valueRoute(method, path, { inputSchema, outputSchema, handler })
}

// App browser: explicit routes and navigation remain app-owned.
session = createSessionClient({ baseURL })  // identity/client owns session + transport
jobsApi = createJobsClient({ request: session.request })
render(AppProviders({ session }, AppRoutes({ jobsApi, navigation: appNavigation })))

// Shared contract schemas define validation and inferred DTOs together.
request({ method, path, input, responseSchema }): Promise<ParsedResponse>
```

### Ownership map
| Owner | Owns |
|---|---|
| App | Schemas, migrations, seed, business services/jobs, routes, access policy, navigation, active config, composition |
| Feature vertical | Feature services, explicit route factories, DTO schemas, browser client/hooks/pages, feature tests |
| Identity client | One auth state and transport policy, including stale-401 protection; no public raw Axios bypass |
| Platform | Config loading, eager instrumentation, logger, database driver lifecycle, KV, HTTP policy, startup/shutdown |
| UI | Existing ADR 0003 stack, DLS conventions and tested interaction primitives |
| AI | Existing provider-facing capability facade and deliberate SDK escape hatches |
| Root tooling | Build/deploy integration, package-boundary checks and sync classification |

- Generic feature pages remain reusable; they do not install app routes or default Todos/Jobs navigation.
- App services retain direct Prisma access. Platform does not acquire models or introduce repositories.
- Platform owns namespace iteration in KV; settings consumes parsed values, not Keyv envelopes.
- Jobs owns adapters, scheduler/worker readiness and durable history independently of console verbosity.
- Basis: current app ownership, settings envelope bug, jobs startup hazard and logging regression.

### Interface depth and readiness
- `openJobs` hides adapter startup, scheduler and worker ordering; failure must not publish a ready queue.
- Platform lifecycle owns rollback/shutdown of acquired resources; features own their internal startup sequence.
- Storage exposes one asynchronous operation surface, replacing conflicting Proxy/getter/promise readiness.
- Explicit middleware versus value routes replaces `Function.length` inference while retaining response policy.
- Browser clients parse responses using feature contracts; consumers cannot merely assert arbitrary `<T>`.
- Platform is deep only if it owns these policies—not if it forwards every infrastructure API.
- Database selection remains URL-based; generation/build/runtime checks must agree on the selected engine.
- Config validation has an explicit boot boundary; instrumentation still satisfies its eager requirements.
- Basis: audited router, storage, session, queue, database and install-time config behavior.

### Red-flag screen
- **Shallow modules:** do not create a package per route, DTO or lifecycle phase; separate only cohesive features.
- **Information leakage:** keep queue metadata, Keyv envelopes and drivers private; expose deliberate extension seams.
- **Temporal decomposition:** no public register→initialize→start sequence; readiness is a returned capability.
- **Pass-through:** route factories retain validation/policy; platform must not mirror feature methods.
- **Split ownership:** identity owns session/transport together; app owns schema; jobs owns queue lifecycle.
- **Two ways:** one storage surface, one engine selector, one response contract; compatibility paths are transitional.
- **Importable internals:** export-map closure requires simultaneous tsconfig/Vite/esbuild alias migration.
- **Hand-synced lists:** co-locate feature tests; derive sync coverage from ownership metadata and test classification.
- Preserve deliberate route/auth/navigation visibility differences rather than generating one universal manifest.
- Derive build/check inputs where possible; verify DLS workflow coverage and root-dist runtime dependencies.
- Basis: wildcard exports/alias bypass, proven test drift, separate visibility lists and root resolution failures.

### Migration costs and what not to split
- Inventory child imports and compile downstream fixtures before narrowing exports; no local-only dead-export pruning.
- Temporary compatibility facades need explicit removal criteria; package moves alone do not justify breaking children.
- Move one vertical with its tests, contracts and sync ownership before retiring corresponding core/shell paths.
- Expect costs in child imports, generated-client placement, aliases, startup wiring and browser build coverage.
- Preserve both engines and app migration histories; track Honker runtime tables explicitly—parity alone is insufficient.
- Do not split service from Prisma with repository boilerplate, UI from its conventions, or AI from needed provider access.
- Do not turn platform into auto-discovery, a generic plugin framework, or a giant application manifest.