# Repeated agent mistake classes

## Corpus / method

- Audit anchor: `ecf8399aa29313916346e6f8f9c67fd914553e81` (branch unchanged). 462 reachable commits; 434 since 2026-01-01; 367 non-merge commits in that window; 73 have fix-prefixed subjects. Reproduce with `git log ecf8399 --since=2026-01-01`, `--no-merges` and subject classification. This is not a bug-rate estimate: squash/merge practices and commit naming distort frequency.
- Read all 462 subjects, selected complete commit bodies/diffs, reverts, current rule files and `.taste`; fetched PR #111: **8 reviews, 17 inline comments** (`pr-111-review.json`, `pr-111-inline.json`, compact `pr-111-inline.tsv`). Count repeated review reports once, not as separate incidents. No claim to all PR reviews.
- **Counts below are conservative evidence-bearing commit counts, not independent outages.** They include origin commits for live defects and multiple revisions of one failed fix. Classes may overlap; do not sum them. Every listed class has ≥2 concrete occurrences. Machine-readable manifest: `evidence-census.tsv`; regenerate/validate ancestry with `pnpm exec node local/plan-support/evidence-census.mjs`.
- `/correct` levels: **A** architecture/single ownership; **T** types; **L** actionable lint/CI; **B** behavior test; **D** docs last. Enforcement proposed, not installed. P1–P4 refer to `prototypes.md`.

## C1 — a green partial graph mistaken for a green repo (5 commits)

**Evidence:** `e9a492e` fixed IDE/types across 33 files and introduced per-client configs; `d93a676` corrected AI Buffer.from after extraction; `3f4c82c` fixed dialog event types; `f191f76` introduced the invalid client type re-export; `960a9c1` introduced an unimported `cn` call.

**Live proof:** root `pnpm exec tsc --noEmit` exits 0, but `pnpm exec tsc --noEmit -p apps/web` exits 2 with exactly:

```text
packages/jobs/src/client/types.ts(9,72): TS2307 '../../server/adapter'
packages/shell/src/components/PasskeyManager.tsx(222,47): TS2304 'cn'
```

`git blame` and `git show 960a9c1 -- .../PasskeyManager.tsx` establish the cn origin; root-supplied note attributed it to `e95a091`, but it is the later composition commit within the same merged DLS work (`1a9baa6`). P2 proves two one-line edits fix both, and replaying `3f4c82c^` dialog produces four diagnostics. The standalone jobs client config also lacks self aliases, producing avoidable TS2307 cascades (`client-typecheck.log`).

**Now:** CI only runs root tsc (`.github/workflows/test.yml:82-83`); root includes server/ai/core only (`tsconfig.json:18-24`). Build transpilation and token lint do not substitute for typechecking.

**Fix: T + L, then A.** Immediately typecheck app browser **and all package source**, including unconsumed kit exports (P2). Then one authoritative project/module graph generates resolver/check coverage; no private-src wildcard shortcuts. Architecture cannot remove ordinary missing names or SDK type errors; actual compiler coverage is the highest effective final guard. Do not postpone this cheap gate behind a package rewrite.

## C2 — shrinking the kit to groot's local consumer graph (2 incidents)

**Evidence:** `1367d54` restored embed() lost in AI refactor (`server/src/core/ai/client.ts`); `f191f76` deleted exports as locally unused and `9e5602a` restored four UI primitives, breadcrumbs/logPerformance and copyFile on verified child demand. The restore explicitly records 30 downstream Select importers. These are two independent API-loss incidents, not seven incidents for seven restored capabilities.

**Now:** AGENTS `13-16`, barrel provenance note (`packages/ui/src/index.ts:11-16`), restored component/server tests, `.taste/architecture/taste.md:3-4`. No CI consumer-contract compilation. P1 fails seven representative imports against the actual September removal while all pass at HEAD.

**Fix: A + T.** Deliberately public kit entrypoints, consumer fixtures, and compatibility checks **before** pruning/export sealing. Maintain proof of downstream demand, not a blanket keep-all-exports exception. A public interface cannot prevent intentional deletion; compiled representative child use and a reviewed removal policy are still needed. Knip/dead-export findings are leads, not deletion authority.

## C3 — memory/lazy-load work or adapters forgetting lifecycle semantics (3 fixes)

**Evidence:** `b1489a2` lazy-load memory pass → `57b8548` explicit revert restoring eager Sentry instrumentation; same pass → `fca6048` caches the resolved Files instance so the synchronous Proxy stops failing every request. `6f36cc9` adds Honker's omitted scheduler loop: scheduled rows previously never fired. Current app manually register→init→startWorkers (`apps/web/src/server/index.ts:38-64`); storage exposes promise/getter/proxy (`core/src/storage/files.ts:49-79`).

**Now:** regression tests for scheduler; storage caches promise result and app awaits warmup; Sentry reverted. Ordering remains public API and comments. `initJobQueue` publishes adapter before successful `start()` (`jobs/src/server/client.ts:17-24`): additional observed risk, not counted incident.

**Fix: A, supported by T + B.** One owner returns only ready capability; storage methods await internal readiness; Jobs start installs queues/handlers/scheduler and unwinds partial failure. Keep instrumentation eager where required. Test first real operation after boot, failed start, repeated close and scheduled delivery. Types cannot prove SDK hooks/schedulers actually run; lifecycle behavior tests remain necessary. No new memory/perf numbers asserted: historical optimization claims were not rebenchmarked.

## C4 — development dependency/configuration state confused with deployable artifact (7 correction commits)

**Evidence:** `f9ff64d` Coolify/Nixpacks Prisma deployment correction; `6e69daa` root-dist native dependency resolution; `2615915` bundled Prisma provider mismatch; `ad66460` bundles dev-server tooling / wrong public asset path; `ef8890e` missing runtime libsqlite3; `afa6e70` non-TTY purge and dev-only prepare; `da4e6c2` second configuration location needed for purge. The last two are one fix-chain, not two independent non-TTY incidents.

**Now:** explicit externals/root dependency duplication, emitted-provider assertion (`scripts/build.mjs:32-55,93-129`), prepare guard (`package.json:47`), workspace/.npmrc purge settings, Railpack apt package. CI builds but does not start an isolated production-pruned artifact (`test.yml:93-96`). CI Node 22, token job Node 20, declared engine 24 are another drift risk, not a counted outage.

**P3:** emitted closure rejects four historical missing runtime declarations after reconstructing `6e69daa^`. At current HEAD it also finds `@prisma/client/runtime/*` emitted imports while `@prisma/client` is dev-only (`package.json:131`); no workspace production owner declares it. This is a **dependency-ownership defect/risk**, not a claimed reproduced pruned boot crash.

**Fix: A + L + B.** Give the deployed server one runtime dependency owner/closure; derive externals from that owner and explicit tested native/dev exceptions. Build both engines, inspect emitted external imports, then boot a production-pruned artifact with no workspace rescue and empty stdin. Retain engine build+boot validation. Lint cannot prove native shared-library availability or install lifecycle; deploy smoke remains necessary.

## C5 — env declarations, conditional variants, masking and empty defaults drift (5 corrections)

**Evidence:** `36c72fe` PORT/Pushover schema declarations; `99e2970` passkey env declarations → `4ba946e` mark them public; `3f4c82c` optional S3 env types/guards + example YAML consistency; `e23d70e` fixes `??` handling varlock's set-but-empty SENTRY_PROJECT in **both** bundlers. Current config interpolation accepts arbitrary names (`config.loader.ts:99-106`).

**Now:** `.env.schema`, generated env types (ignored), Zod config, runtime optional checks, docs; requirements are conditional in `.env.schema:88-101`. Installation/postinstall traverses Varlock/Prisma config (`package.json:46`, `47f2b7a`).

**Fix: A + T + L.** Preserve one env schema, parse into feature-owned discriminated config (local vs S3), derive/interrogate overlapping YAML interpolation metadata, share Sentry build metadata calculation. Gate referenced schema keys/public response classification and fresh-environment install/build. Types cannot decide whether a new value is safe to disclose; that policy remains a review judgment, not blanket @public.

## C6 — database state changed outside migration ownership (2 incidents)

**Evidence:** `d024397` removes db-push after a **documented downstream P2022 production login outage**: dev schema changed, no migration shipped; `4b8c990` records nine Honker tables/indexes that caused drift/drop proposals after runtime boot. Historical commit openly added guarded SQL; later `2506173` clarifies Prisma-only workflow. Do not copy that emergency historical SQL as a sanctioned migration-generation path.

**Now:** Prisma-only scripts/AGENTS; parity test compares duplicated domain models but strips @@ignore infrastructure (`schema-parity.test.ts:42-70`). P4: HEAD passes runtime ownership; reconstructing the real Honker omission gives **23 ownership findings** (9 new tables + 5 new indexes + 9 missing Prisma declarations), while the existing parity test is still 4/4 green.

**Fix: A + L + B.** Single canonical app-owned domain model input → provider schema rendering; per-engine infrastructure fragments explicit. Still generate migrations using Prisma. Fresh/upgrade database + idempotent queue bootstrap must agree with recorded migration/model ownership; parity alone cannot prove it. Honker's inherent idempotent bootstrap remains supported, not prohibited; enforce **no unmanaged drift**, not “no runtime DDL.” Prisma client provider must match active URL at boot as well as build.

## C7 — testing global queue state and third-party scheduler timing (7 corrections)

**Evidence:** July run `086ef68` initial suite → `b6ae389` pickup timing → `015cbf2` requery/archival race → `4ed6b29` retryLimit:0 → `3685329` stop asserting vendor maintenance transitions → `1f71efb` global purge races across suites → `f19a5d0` deterministic failed-row query seeding. `a651fc4` later fixes timeout-vs-poll-valve mismatch, shared-file fsync contention and a dead-letter poll satisfiable by another suite's rows.

**Now:** per-queue cleanup and snapshot assertions in some tests, longer ceilings, direct query-state seeds; all server files still share test DB setup (`tests/server/setup.ts:1-10`). These are real improvements, not reasons to globally serialize tests.

**Fix: A + B.** Isolate database/schema or queue namespace per worker/test, central fixture owns create/cleanup; poll observable adapter-owned outcomes and assert the snapshot that satisfied the condition. Separate query-normalization tests from delivery/scheduler contract tests. Provider-specific liveness remains a deliberately bounded integration test. Types cannot eliminate disk/worker timing; separation of state can eliminate cross-suite interference.

## C8 — symptom fixes trade one row behavior for another; E2E derives identity from presentation (8 code/test revisions)

**Evidence:** full PR #111 chain is 9 commits: `c650d93`, `19a086c` (**changeset only**), `33d3b67`, `f204b79`, `0a14c89`, `4f1cfb2`, `92d4705`, `4cf9cef`, `9fae663`; only 8 changed code/tests. Five changed the actual JobsTable. Repeated errors are confirmed by 17 inline review comments, not inferred from titles:

- `3694753902` at `f204b79`, JobsTable:166: nested Checkbox button inside Link is invalid; preventDefault patches semantics, not structure.
- `3694816992` at `0a14c89`, E2E:23: full UUID locator cannot match displayed six-character id.
- `3695036730` at `4f1cfb2`, JobsTable:202: action-column layering disables chevron navigation.
- `3695101306` at `92d4705`, JobsTable:166: stretched overlay blocks text selection.
- `3695150232` at `9fae663`, JobsTable:160: changing to name-only link loses full-row navigation.
- Cleanup/ownership repeatedly corrected: comments `3694713723`, `3694753900`, `3695101302`, `3695150234`.

Independent locator-drift corroboration: `17848b5`, `389527c`, `f191f76` updated selectors as UI copy changed. Don't count three identical review repeats as three bugs.

**Now:** overlay + z-index (`JobsTable.tsx:160-177,202-211`); E2E still uses Tailwind class selectors/truncated identity, toast-or-list-diff ID capture and catches/logs teardown failures (`verify-job-selection.spec.ts:17-23,43-60,67-113`). The comment says “fail loudly,” but catch prevents cleanup failure propagation. This is current residual risk, not proof every run flakes.

**Fix: A + B.** One tested navigable/selectable-row interaction owner, separate link/control targets and stable full raw-id accessible/data identity. Central fixture captures ID directly from create response and deletes by API in finally; keep UI creation covered in its own test. Browser contract tests cover click, keyboard, modifiers, actions, text selection, responsive modes. Lint alone cannot prove hit-testing/AT semantics. Full-row versus text-selection priority is a preference decision; record it once and test the selected contract.

## C9 — primitive tokens clean while page conventions drift (4 reconciliation commits)

**Evidence:** `f4011a3` CSS-variable design consolidation; `03be5dc` form spacing; `399ee35` shared primitives/skeleton enforcement; `e95a091` closed type scale and additional DLS rules. ADR 0001 context records mixed page heading scales, tracking and hover/metadata conventions even when the original token gate was green.

**Now:** nine actionable token rules (`scripts/check-design-tokens.ts:62-158`), CI + precommit, typography/list-row/fields/stat components. Source directories and CI scheduling filters remain hand-synced (`check-design-tokens.ts:34-39`; workflow paths).

**Fix: A + L + B.** Keep existing stack (ADR 0003); use shared page/interaction/typography structures to hide convention choices, derive checker coverage from source ownership, keep visual smoke for nonlexical issues. The existing actionable lint is a **good /correct example**, not something to replace with a longer DLS guide. Human visual judgment cannot all be encoded in types.

## C10 — layout/sync/setup change neglects another owner/path/state (6 corrections)

**Evidence:** `eb70d0b` wrong sync layer paths; `f23a88b` phantom deletions; `2fb3fc2` collision with dirty project files; `0cd8077` git rm needs -r on directory collision; `8346573` stale setup script; `6339894` setup ordering/repo guard. Current live classifier marks shared job source `sync`, but its worker/parity/schema tests `drift` (`sync-classification.log`; pattern paths `patterns.ts:60-68` don't cover actual `tests/server/server`, `api/jobs`, `prisma`).

**Now:** common patterns.ts and sync test suite (`tests/server/groot/**`); immutable state/exclusion guards. Root supplied `.groot/boilerplate-sync.json` as a manifest, but it contains baseline/exclusions, not defaults (`:6-11`).

**Fix: A + L + B.** Co-locate kit tests or declare source/test ownership once and derive sync/check roots; reject unclassified managed artifacts. Setup/migrate-layout remains idempotent, collision-safe, filesystem-tested. Keep project schema/config exclusions explicit; never regenerate a child's sync baseline from groot's baseline. Path typing alone cannot know a dirty external worktree's state.

## C11 — implementation shipped without corresponding release metadata (6 backfills)

**Evidence:** `e97ecc8`, `8c6fb5d`, `a7e8d26`, `b0a391b`, `18e3200`, `c097350` add changesets for already-landed changes. `.taste/docs/taste.md:3` records repeated backfill requests. The July row chain's metadata-only `19a086c` is corroboration, excluded from this count.

**Now:** changesets/release workflow plus preference/docs; no demonstrated package-diff→changeset completeness gate. CI release fragility also generated `0d96902`→`475a31c`→`5feeafe` retry/fallback chain; invalid action SHAs/duplicate pnpm versions recur (`7f414be`/`8873856`, `f9cc070`/`4ab5b8b`). Treat those as tooling evidence, not additional release-content incidents.

**Fix: L (mechanical completeness) + D (semver judgment).** Compare changed managed package/API surfaces against changeset entries, with explicit no-release reasons for docs/internal-only changes. Generation cannot infer user-visible compatibility or truthful bump severity. Avoid producing meaningless patch changesets for every commit. This is one case where a higher-level architecture rewrite would not solve the human policy decision.

## C12 — representation details leak across layers and casts bless the wrong shape (3 corrections)

**Evidence:** `1367d54` returns queueName missing from rerun response, fixing undefined frontend navigation; `4c0a471` fixes stale-401 session generation, falsy DELETE payload and form field typing; `db55e89` optimizes settings enumeration via raw SQL, then `b1b9499` fixes treating Keyv's storage envelope as an AppSetting. Current raw JSON cast remains in `core/src/settings/app-settings.service.ts:37-53`; browser/server separately state API response envelopes (`shell/src/lib/api.ts:14-29`; core utils).

**Now:** auth-generation protocol, some schema-derived request DTOs, adapter type reuse. The attempted type reuse itself has the broken path in C1; `QueueJob` remains pg-boss-shaped, `state: string` (`adapter.ts:59-79`) while client tabs, stats and server validators maintain differing state lists.

**Fix: A + T + B.** Put Keyv iteration/decoding behind KV owner; put browser-safe job/request/response contracts in a dependency-leaf contract module, inferred from runtime schemas. Validate HTTP/DB/queue boundaries once, not at every internal call. Preserve direct Prisma service access—adding repositories merely forwards the same information leak. Types cannot make an asserted raw SQL row/JSON cast true; boundary behavior coverage must run real encoding/decoding.

## Rules, preferences and what the evidence does NOT establish

| Existing instruction | Actual current enforcement | /correct outcome |
|---|---|---|
| Packages never import apps (`AGENTS.md:10-12`) | No explicit boundary rule found; no current violation demonstrated | Add prospective resolved-edge guard and explicit exports/resolver sealing; **not** counted as repeated actual reverse import |
| Do not prune kit for zero local importers (`:13-16`) | Docs + some component/service tests, no child compilation | P1 consumer gate, then child contract inventory |
| Prisma-only + both schemas (`:17-19`) | Scripts remove db-push shortcut; parity ignores infra | P4 drift check + canonical shared model source; command-policy guard if needed |
| One Prisma constructor (`:20`) | One observed source construction, no dedicated enforcing check | Private constructor export boundary / lint; **not** evidence of two constructor violations |
| DATABASE_ENGINE regeneration (`:21-22`) | Build-provider guard exists, docs/CLI selector stale | Remove obsolete knob, make URL/generation/build/boot one path |
| pnpm-only | User rule; current hook still runs npm check:tokens and doctor script uses npx (`vite.config.ts:46`; `package.json:56`) | Align scripts structurally; no invented history count |
| Security release-age/trust policy | `pnpm-workspace.yaml` gates + exact prisma exclusion | Preserve; modified .taste security/workflow files were read, never changed |

`.taste` additionally records brainstorm-only, push-after-work, latest-dependency verification, maximum AI reasoning, stack choice. These are operator preferences/corrections, **not automatically repeated code bugs**. ADR 0002→0003 is an explicitly failed spike/decision reversal; Kumo code never landed, so do not inflate the code-revert count. The one explicit code revert is `57b8548`.

Root-supplied Oct 15 `agent-friendly-architecture-autopilot` child run (12 PRs, AF1–AF9) is context, not independently fetched proof. Transfer candidates: import boundary guard, full typecheck/ratchet, browser-safe job envelope and docs-path checker. Do not import finance-only money/AmountDisplay/transfer DTO architecture into groot; do not assume the child's graph/config is identical.
