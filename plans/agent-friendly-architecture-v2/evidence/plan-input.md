# Plan input — agent-friendly groot

## Problem / target

At `ecf8399`, a local edit can satisfy root checks while breaking a browser module, a child consumer, a production dependency closure, or an app-owned DB migration. The common failure is **hidden ownership + incomplete proof**, not insufficient agent prose. Preserve the kit/app split, direct Prisma feature services, both engines and ADR0003's existing UI stack. Root owns final plan/review; this is an analysis/sketch, not approval to implement.

## Two structurally distinct candidates

| | A: seal/deepen existing five packages | B: feature verticals + runtime platform |
|---|---|---|
| Shape | Keep core/ui/shell/ai/jobs; explicit public surfaces, ready resource owners, shared pure feature contracts; app composes | identity/settings/storage/notifications/jobs vertical packages, browser-neutral contracts; new platform owns runtime |
| Depth | Hide registration/startup/adapter/wire details behind ready capabilities; preserve direct service→Prisma | Feature owns HTTP↔browser contract end to end; platform hides driver/config/lifecycle policy |
| Cost | Resolver/export/CI fixes plus targeted API changes; bounded child migration | Broad imports/package moves, generated-client placement, aliases, sync patterns and startup change together |
| Main risk | Merely adding barrels/facades without deleting bypass paths; compatibility shim creep | Shallow platform wrappers and feature factories; new global lifecycle owner duplicating feature cleanup |
| Benefit proved here | P1–P4 apply without moving all features | Contract cohesion useful; no reproduced defect requires wholesale package split |

Two independent one-shot sketch runners and a separate same-model judge were used (not a multi-model claim). Full drafts: `candidate-a.md`, `candidate-b.md`, `cross-judge.md`. Both were read end-to-end. Rubric1–5: kills observed mistakes, interface depth/ownership, child compatibility/sync, migration risk (higher=safer), rerunnable enforcement.

| Candidate | Mistakes | Depth | Compatibility | Migration | Proof | Total |
|---|---:|---:|---:|---:|---:|---:|
| A, my score |4|4|4|4|4|20/25|
| B, my score |4|4|3|2|3|16/25|
| Cross-judge |same|same|same|same|same|A20/B16|

Scores are design judgments, not measured outcomes. Both designs improve only if bypasses are actually removed and tests ship with the change.

### Red-flag screen (architect reference applied)

| Red flag | A | B | Synthesis constraint |
|---|---|---|---|
| Shallow module / pass-through | New start wrapper can merely forward3 calls | Platform can mirror every feature API | One owner must hide actual policy/readiness/rollback; no extra repository/controller/model ladder |
| Information leakage | Raw Express/Prisma/queue metadata still exposed if only barrel changes | Feature contracts can re-export SDK wire types | Contract DTOs parsed at boundaries; deliberate Prisma use remains in services, not browser contracts |
| Temporal decomposition | register/init/startWorkers all still importable | Factories→platform lifecycle can preserve ordering recipes | Return ready resource; adapters/scheduler/worker ordering private |
| Split ownership | Root build + workspace deps; env/YAML; duplicated schemas | Platform and feature both closing resources | One runtime dependency owner; one schema input; exactly one disposer per acquired resource |
| Two ways | Existing async/sync storage and wildcard aliases survive | Old core/shell + new vertical compatibility layers survive | Migrate real callers and delete internal old path in same wave; external kit breaks need explicit child migration/release |
| Importable internals | exports insufficient while TS/Vite/esbuild alias src | Same alias problem after renaming packages | Export-map/private-path boundary and resolver migration are one change, with negative import fixtures |
| Hand-synced lists | Source/test/check roots still manual | More packages make manifests larger | Ownership inventory derives sync/check coverage; route/auth/nav visibility stays explicit, not universal auto-registration |

## Synthesis decision

**Base A.** It solves the demonstrated errors without making every child migrate a new platform package. Graft B's **feature-owned browser-safe contract subpaths + co-owned tests**, initially inside existing packages, not a giant new contracts bag or a package per DTO. Example: `@groot/jobs/contracts` and an explicitly pure `@groot/core/contracts/session` subpath; graph gate forbids browser imports from other core paths. This is a proposed surface, not existing code. If contract purity cannot be enforced with these paths, extract one small leaf package later based on actual consumers.

Rejected from A: treating native Honker bootstrap as forbidden schema writing. Preserve supported idempotent bootstrap; enforce that it introduces no unmanaged drift. Rejected from both: long-lived compatibility shims, universal plugins/discovery, generic repository wrappers, declaring every dead local export permanent, and pretending P1/P3 prove exhaustive API/production boot compatibility.

## Usage first (proposed caller experience)

### App server composition

```ts
// Conceptual signatures, not implemented code.
const core = await openCore({ configFile: "config.yml" });
const jobs = await openJobs({ core, mode: "worker", definitions: [summarizeTodos] });
await serveApp({
  core,
  routes: buildAppRoutes({ jobs }), // app-owned auth/route composition
  dispose: () => jobs.close(),     // jobs owns its adapter/workers/scheduler
});
// core handles storage readiness, instrumentation policy and database lifecycle;
// serveApp listens only after ready inputs and owns final core close.
```

The app decides which features/routes exist; core never imports jobs/apps. No caller can acquire a queue then forget to start its scheduler. Worker mode requires ≥1 definition; enqueue-only is an explicit different mode. Partial failure rolls back acquired resources before publication; an app-level try/finally owns composition failure between openJobs and serveApp.

### Domain service / browser

```ts
// App service still queries Prisma directly: no pass-through repository.
const todo = await prisma.todo.create({ data: createTodoSchema.parse(input) });

// Browser contract is a schema-owned DTO, never server adapter/Prisma import.
import { jobListResponse } from "@groot/jobs/contracts";
const jobs = await session.request({ url: "/jobs", response: jobListResponse });

// One async storage operation path; caller never sees Files Proxy/readiness.
await storage.upload({ key, body, contentType });
```

### Tests / downstream consumer

```ts
await withJobsFixture({ engine }, async (f) => {
  const id = await f.createJob({ name: "todo-summary", data: {} });
  // Fixture owns captured raw ID, queue/schema isolation and API cleanup finally.
  await f.page.getByTestId(`job-${id}`).getByRole("checkbox").click();
  await expect(f.page).toHaveURL(/\/jobs$/);
});
// Independent UI-create smoke captures the create response, not toast text.
// Downstream compile fixtures import only intended public capability entrypoints.
```

## Module/type sketch (no bodies)

```text
apps/web/
  server/index                 compose ready capabilities + app routes/handlers
  server/api/todo              app-owned service/routes/schema/jobs
  client/App                   app-owned routes/navigation
  prisma/domain.prisma         canonical app-owned shared models (proposed)
  prisma/engines/*              provider headers + explicit infrastructure fragments
  prisma/schema.{sqlite,postgres}.prisma   generated/checkable provider views
  prisma/migrations-*           Prisma-generated migration histories, app-owned

packages/core/
  public server, database, logger, storage, config, feature routes
  contracts/session            pure runtime schemas + inferred public DTOs
  internal/{drivers,kv-wire,instrumentation,...} not externally importable
packages/jobs/
  contracts                    pure request/response schemas + inferred types
  server                       ready jobs API; private adapters/worker registry
  client                       dashboards/API consuming contracts, no server imports
packages/shell/                one session+transport owner; generic layout/pages
packages/ui/                   existing primitives/DLS + interaction owner
packages/ai/                   current provider facade, explicit supported escape hatches
```

```ts
// Illustrative contracts; implementations intentionally absent.
type WorkerMode<D> = { mode: "worker"; definitions: readonly [D, ...D[]] };
type EnqueueMode = { mode: "enqueue-only"; definitions?: never };
interface ReadyCore {
  readonly storage: AsyncStorage;
  // Database construction stays private; existing singleton remains service API.
  close(): Promise<void>; // idempotent; invoked by the one composition owner
}
interface AsyncStorage {
  upload(input: UploadInput): Promise<StoredFile>;
  download(input: { key: StorageKey }): Promise<Download>;
  copy(input: { source: StorageKey; target: StorageKey }): Promise<StoredFile>;
}
interface ReadyJobs {
  enqueue<I>(job: DefinedJob<I>, data: I): Promise<JobId>;
  list(query: JobQuery): Promise<JobPage>;
  close(): Promise<void>; // tears down workers/scheduler/adapter, idempotently
}
declare function openJobs(
  options: { core: ReadyCore } & (WorkerMode<JobDefinition> | EnqueueMode)
): Promise<ReadyJobs>;
// DefinedJob owns raw-payload parsing; erased internal dispatch is private.
// JobPage/JobId/JobQuery inferred/validated in contracts, no pg-boss wire fields.
declare function valueRoute<I, O>(spec: {
  method: HttpMethod; path: string; input: Schema<I>; output: Schema<O>;
  handle(input: I, context: RequestContext): Promise<O>;
}): RegisteredRoute;
// Express middleware registration is a separate typed operation, not arity inference.
```

These shapes narrow the dangerous boundary, not every mature library capability. Keep streaming/download behavior and empty204 routes explicitly representable when replacing createRouter; do not bolt all route shapes into optional-field bags. `ReadyCore` is a ready-resource proof, not an object exposing init/validate/connect/load stages. Failed construction cannot return a ready object. Definitions/context types above are placeholders to derive from existing schemas, not a proposed implemented generic framework.

## Ranked moves / dependency order

Effort: S≈one small change, M≈several verified changes, L≈cross-package+child rollout. These are scope estimates, not calendar promises.

| Rank / move | Kills or contains | Enforcement / proof | Effort; risk | Order |
|---|---|---|---|---|
| **0 Complete typecheck now; fix two live defects** | C1 | `pnpm typecheck` runs server + app browser + all unconsumed package source; inventory enforces every TS source belongs to a checked project. **P2** red2→two one-line fixes→green; real old dialog red4. | **S; low**. Don't enable global suppressions/ratchet over these two. | First; no rearchitecture dependency |
| **1 Declare compatibility surface before sealing it** | C2, C1, C12 | Compile retained child consumers/public subpaths; deliberate signature/API baseline; then explicit exports + aliases migrated + private relative-path/negative import fixtures. **P1** catches actual seven removals. | **M; medium** child break risk; retain legitimate SDK/Prisma service use. | After0; inventory children before any deletion |
| **2 One production owner + emitted-closure/deploy gate** | C4, partsC5 | Move runtime-only-in-dev Prisma declaration to actual runtime owner; derive externals; **P3** red on actual native dependency omissions and today's Prisma placement. Then CI isolated prod-pruned **boot** both engines, non-TTY stdin, native loading and health probe. | **M; medium** root-vs-app deployment choice; retain existing artifact owner initially. | After0; use1's public boundaries, no package rewrite required |
| **3 Migration/runtime state ownership guard; remove obsolete engine path** | C6, C4, C5 | **P4** native drift red23 while parity green4. Add full schema-definition fresh/upgrade/repeated-bootstrap checks. Derive sqlite/postgres provider files from app-owned domain+engine fragments; generator emits schemas, **not SQL**; Prisma creates migrations. Remove DATABASE_ENGINE test selectors/docs and validate provider at boot. | **M; medium-high** app data/child migration safety; baseline schema comparison required before generator rollout. | Start guard after0; generator after P4 production-quality diff/upgrade proof; do not sync app business schema |
| **4 Sync checks with owned source, not stale path lists** | C10, all future mitigations | Ownership inventory classifies package sources/tests/checks; derive sync/check roots and CI coverage; fail unclassified kit regression files. Live classifier already proves current worker/schema/parity tests return drift. | **S/M; medium** accidentally syncing child app tests/schema is the risk. | Alongside1–3 before exporting their checks to children |
| **5 Ready-resource APIs, no caller startup recipes** | C3, C4, C12 | Implement openCore/openJobs with typed worker/enqueue modes, one async storage path; hide register/init/worker internals. Behavior tests replay fca6048 and6f36cc9 (not yet prototyped here), failure rollback and no listen-before-ready. | **M/L; medium-high** SDK eager instrumentation + lifecycle shutdown. | After1/2/3 ownership constraints; one capability at a time |
| **6 Isolated fixtures + one row interaction contract** | C7, C8 | Per-worker/test DB/schema or unique queue ownership; fixtures capture API IDs+finally cleanup, never swallow failures; stable raw-id identity. Browser interaction matrix + a component seam; no artificial sleeps/global purge. Historical chains/reviews establish need; **not browser-prototyped here**. | **M; medium** row hit-test/selection tradeoff needs product choice. | After0; independent of5; sync ownership4 first/with it |
| **7 Browser-safe schema contracts + owned decoding** | C12, C1, C5 | jobs/contracts inferred DTOs with runtime parser; KV owner enumeration returns parsed settings; unify session/transport auth owner. Pure-contract/browser graph check rejects Node/env/Prisma dependencies. P2 proves current server-type shortcut fails; runtime contract redesign still needs targeted test proof. | **M; medium** accidental request/response behavior changes; no wholesale transport swap. | After1; before broader route API migration |
| **8 Derive check coverage; keep DLS enforcement** | C9, C10 | Existing actionable9-rule gate remains; derive UI input roots or drop fragile CI paths; test path coverage. Interaction/composition owner instead of CSS repetition; visual smoke for nonlexical drift. | **S/M; low-medium** don't adopt Kumo dependency. | With4; UI changes with6 |
| **9 Release completeness gate, not automated semver guesses** | C11 | Changed managed/API surfaces require package-matching changeset or reviewed no-release reason. Same command locally/CI, release bot exemptions explicit. | **S; low** truthful bump severity remains review. | After inventory1/4; independent runtime work |

**Top three:**0 (stop false-green now),1 (protect shipped kit then hide internals),2 (prove the artifact can resolve what it ships).3/4 are close behind and prerequisites for safely syncing larger runtime changes. Higher-frequency row/job fix chains justify6, not a new framework.

## Acceptance gates and honest proof boundaries

- One local `pnpm verify` invokes the **same** checks as CI; no “documented check” absent from required CI. Type coverage inventory and compatibility fixtures ship first.
- For every new guard, rerun one recorded historical failure plus a positive control. Patches/logs from P1–P4 are retained. New boundary/privacy/row/lifecycle/changeset guards are proposed, not falsely marked prototype-proven.
- Test production from the real `dist/` resolution location with no dev/workspace fallback. P3 has not done that; it proves only declaration coverage.
- Test migrations via supported Prisma workflow on fresh+upgraded DBs for both engines. P4 currently compares added table/index names + mapped declarations, not full definitions or Postgres.
- Compile actual child consumers, including unconsumed public paths. P1 is representative imports only, not full API-signature/behavior compatibility.
- Baseline and compare lifecycle perf/memory before optimizing further; do not count the historical “lazy module savings” as usable improvements after their regressions. The only new timing here is a one-run ~5s browser tsc cost estimate; no runtime speedup claim.
- Exceptions, if any, are per-edge/line with reason, expiry and approval; no blanket @ts-ignore, wildcard-private alias, or “ignore unused packages” to get green.

## What not to do

- No repo-wide file moving or new runtime platform before proof that present owners cannot absorb the invariant.
- No Knip-directed package export pruning based only on this checkout. A dead-export scanner cannot see the shipped kit's consumers unless provided them.
- No migration SQL generator, db-push shortcut, synced app business schemas, or “parity green means migrations safe.”
- No dependency-age/trust-policy weakening for convenience, including prototypes; none was done here.
- No broad casts/envelope interfaces copied into browsers, optional-field state bags, adapter metadata as public job DTOs, or wrapper layers forwarding Prisma.
- No serialize-all-tests workaround for shared state; isolate mutable ownership. Do not remove real scheduler delivery tests merely to get determinism.
- No new long agent manual. Keep a short rule→enforcer table, remove obsolete rules once structure makes them impossible, docs only for genuine product/policy judgment.

## Child autopilot transfer (root-supplied, not independently verified)

Oct15 `agent-friendly-architecture-autopilot` reportedly ran12 PRs AF1–AF9 in **nesins-finance-app**, not groot. Transfer **ideas**, not configs blindly:

- Import lint and typecheck ratchet: relevant; groot has only2 current app-client errors, so fix them and use a zero-error full graph rather than a permanent ratchet.
- Browser-safe job envelope/query-key ownership: relevant where groot has repeated schema/type/transport coupling; audit actual demand first, don't create a state library framework.
- Docs-path/check rules: useful lower-rank mechanical guide accuracy check, not a substitute for ownership or behavior gates.
- Money boundary, AmountDisplay and transfer DTOs: finance domain; **do not add to generic groot**.

## Tradeoffs accepted / next unit

We accept a broader initial verification command in exchange for honest repo-wide green; preserve public kit APIs during consumer migration rather than minimize exports immediately; keep intentional engine infrastructure exceptions instead of pretending schemas are byte-identical; accept app-owned composition instead of auto-discovery. Public Prisma for server services remains a deliberate rich surface, not a target for generic wrappers.

**Next independently verifiable unit:** add complete browser/package tsc coverage to pnpm+CI and make the two one-line defect fixes, with red/green evidence from P2. No human architecture checkpoint is needed for this reversible guard unless root decides otherwise.

## Remaining open questions (preference/policy only)

1. **Compatibility promise:** how many child versions/releases must a deliberate public API removal support, and is a coordinated one-wave child rollout acceptable? Mechanism is proved; retention policy is not inferable from git.
2. **Row interaction priority:** whole-row navigation, selectable/copyable values, keyboard/modifier-link semantics and controls must have one agreed contract. If they conflict for a chosen implementation, which interaction wins? The nine-commit chain cannot settle product preference.

Root-dist is the default deployment owner because that is the current artifact; changing it to an independently deployed apps/web package is an optional future preference, not a prerequisite or unresolved technical blocker. Unrun pruned-boot/Postgres/full-schema/row tests are **work to implement**, not questions to hand back to the human.
