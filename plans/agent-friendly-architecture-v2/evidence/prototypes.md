# Falsification prototypes

All four are throwaway branches from **detached ecf8399**. No install, push, main-branch commit, main source edit or generated-client write. Existing `.taste` edits left intact. Node v24.18.1, pnpm 10.32.1. The retained patches contain the check itself; replay patches contain only worktree mutations used for falsification. Commands below use pnpm, never npm/npx.

## Setup / reproducibility

Each was created with:

```sh
git worktree add --detach /tmp/proto-N ecf8399
git -C /tmp/proto-N switch -c audit/agent-architect-proto-N
```

For cheap checks, worktrees symlinked main `node_modules`, `env.d.ts`, each package's node_modules, and `core/generated/prisma` read-only by convention. Checks only read these paths. Generated client was the existing SQLite build. **This is not an isolated production install proof.** No `pnpm install` ran. Prototype commits used `VITE_GIT_HOOKS=0` solely to avoid production hooks on throwaway files.

Checks are retained as `prototype-source/proto-N.patch`; branch-tip summaries in `proto-N-commit.txt`. After cleanup the SHAs may eventually be garbage-collected; patches, commands and captured output remain the rerunnable artifact.

## P1 — compile an actual retained kit consumer (C2)

- Branch: `audit/agent-architect-proto-1`
- Commit: **3249e2dd6c60b1bd2c12516029c7ea444fc843ec**
- Files: `prototype/consumer.tsx`, `prototype/tsconfig.json` (in retained patch).
- Consumer imports Alert, Pagination, Select, Tooltip public subpaths; addBreadcrumb/logPerformance logger exports; copyFile service export. These are capabilities restored on demonstrated downstream demand in `9e5602a`, not an arbitrary keep-everything export list.

```sh
pnpm --dir /tmp/proto-1 exec tsc --noEmit -p prototype/tsconfig.json
# HEAD: exit 0 (proto-1-pass.log)
```

**Real historical falsification:** reconstruct the relevant `f191f76` deletion state: deleted four UI files and breadcrumbs, restored that commit's logger factories/index/context and storage.service. Retained exact reconstruction is `prototype-source/proto-1-replay.patch`, applicable to P1 tip. Including historical logger context avoids an artificial dangling-import error from a partial replay.

```sh
git -C /tmp/proto-1 apply /absolute/path/proto-1-replay.patch
pnpm --dir /tmp/proto-1 exec tsc --noEmit -p prototype/tsconfig.json
# exit 2; exactly seven representative consumer errors
```

```text
consumer.tsx(1..4): TS2307: @groot/ui/{alert,pagination,select,tooltip}
consumer.tsx(5): TS2614: no exported addBreadcrumb / logPerformance
consumer.tsx(6): TS2305: no exported copyFile
```

Full output: `proto-1-fail.log`. **Proves:** a consumer fixture would have rejected the actual locally-green dead-code pass. **Does not prove:** exhaustive API coverage, signature/semver compatibility, browser behavior, or export-map privacy (current aliases resolve to source). Production version should compile representative child consumers plus deliberate API/signature baselines, not freeze accidental internals forever.

## P2 — compile the entire browser surface (C1)

- Branch: `audit/agent-architect-proto-2`
- Commit: **eb01c2f442acc2e419c84e1615901ea5d69058c4**
- File: `prototype/tsconfig.client.json`: one config includes apps/web browser + **all** ui/shell/jobs-client source, with complete aliases. It covers unconsumed kit files, not just those imported by the example app.

```sh
pnpm --dir /tmp/proto-2 exec tsc --noEmit -p prototype/tsconfig.client.json
# exit 2, exactly the two defects already in ecf8399
```

```text
packages/jobs/src/client/types.ts(9,72): TS2307 '../../server/adapter'
packages/shell/src/components/PasskeyManager.tsx(222,47): TS2304 'cn'
```

`proto-2-fail.log`; original `pnpm exec tsc --noEmit` in main exited 0 (`root-typecheck.log`). Existing standalone jobs client tsconfig also lacks self aliases: `client-typecheck.log` records 17 diagnostics, 16 self-alias/derived errors plus the actual broken relative path. Do not confuse that config noise with 17 independent product defects.

**Positive control:** two one-line source corrections **in worktree only**:

```diff
-export type { QueueJob as Job, ScheduledJobInfo as ScheduledJob } from "../../server/adapter";
+export type { QueueJob as Job, ScheduledJobInfo as ScheduledJob } from "../server/adapter";
+import { cn } from "@groot/ui/lib/utils"; // in PasskeyManager imports
```

Unified browser tsc then exits 0 (`proto-2-pass.log`); direct `-p apps/web` also exits 0 (`proto-2-fixed-app.log`). Corrections retained in `prototype-source/proto-2-replay.patch`.

**Second real historical falsification:** on the corrected worktree, replace only dialog with `git show 3f4c82c^:packages/ui/src/dialog.tsx`. Same check exits 2 with **four** event-type diagnostics at 65/72/80/81 (`proto-2-dialog-fail.log`). Restore dialog from ecf8399 afterward. This proves coverage catches a real old SDK signature break as well as today's errors. It does not require a new lint implementation or project-reference migration first.

### Requested timing / perf gate

Main `pnpm exec tsc --noEmit -p apps/web`: **4.80s wall**, exit2, exactly2 errors. Corrected worktree same command: **5.04s**, exit0. One run each, **not** a performance comparison/speedup claim. `/usr/bin/time -p` captures full pnpm+tsc process; no incremental flag/cache; diagnostics confirm real work, not a no-op. Host2 cores, load0.47/0.39/0.27 sampled between runs. No profiler/limiter analysis, so this is only a local order-of-magnitude budget estimate, not CI p95. Files: `typecheck-app-timing.txt`, `proto-2-fixed-app-timing.txt`, `timing-context.txt`.

**Result:** an immediately usable `pnpm`/CI typecheck step is cheap relative to waiting for a full test/build run. Package standalone configs still need deduping/fixing if retained; the prototype unified config already includes every browser source file. Add a source-coverage inventory if retaining separate configs, so future packages cannot disappear from checking.

## P3 — check emitted server dependency ownership (C4)

- Branch: `audit/agent-architect-proto-3`
- Commit: **4071c0fc850320d7c36833e2d0cf880783f7ca57**
- File: `prototype/check-runtime-closure.mjs`.
- It actually runs esbuild against app/server + current workspace source/generated client with existing aliases/external policy and `write:false, metafile:true`. It checks emitted external bare imports against **root production dependencies**, exempting Node builtins and one explicit dynamic dev-only vite-plus edge. It does not merely scan package.json for a preselected five-package list.

```sh
pnpm --dir /tmp/proto-3 exec node prototype/check-runtime-closure.mjs
```

**Current HEAD result:** exit1, 80 external emitted edges, **3 import-path ownership errors**:

```text
@prisma/client/runtime/client (import-statement)
@prisma/client/runtime/query_compiler_fast_bg.sqlite.mjs (dynamic-import)
@prisma/client/runtime/query_compiler_fast_bg.sqlite.wasm-base64.mjs (dynamic-import)
```

All share one root cause: `@prisma/client` is dev-only (`package.json:131`) despite generated runtime imports. `proto-3-current.log`; emitted graph retained as `prototype-source/proto-3-metafile.json`.

**Positive control:** move the existing @prisma/client declaration from devDependencies to dependencies in the worktree (same version, no install) → exit0, 80 edges, zero errors (`proto-3-pass.log`). This proves declaration ownership, not an actual pruned install.

**Real historical falsification:** keep that control, then remove the five root additions from `6e69daa` (`@prisma/adapter-better-sqlite3`, honker-node, better-sqlite3, pg, sqlite3). Existing source/current bundler reconstructs the exact historical root-ownership error, not a whole historical lockfile environment. Same command → exit1, **four missing emitted runtime packages**:

```text
better-sqlite3  pg  @russellthehippo/honker-node  sqlite3
```

`proto-3-fail.log`, exact package mutation in `prototype-source/proto-3-replay.patch`. Adapter-better-sqlite3 is bundled under current settings when removed from root, so it is **not** falsely reported as a missing bare import.

**Bounds:** SQLite only; no Postgres generation, pruned install, native boot, shared-library or non-TTY install test. Regex extraction of current build external literals is a prototype convenience; production check should consume the builder's real returned metafile/options, not parse source text. Dynamic-only exemption does not prove a guard remains correct—isolated production boot must. This rejects the real historical error mechanism but does not claim every deploy failure is solved.

## P4 — migrations versus live queue bootstrap ownership, beyond model parity (C6)

- Branch: `audit/agent-architect-proto-4`
- Commit: **2b1bd1de419f49541e482e052c0305616d19dffc**
- File: `prototype/check-runtime-schema.mjs`.
- Creates a new `/tmp/groot-schema-proof-*/test.db`, applies **existing** SQLite migration SQL in order via better-sqlite3, snapshots sqlite_master tables/indexes, opens the actual honker native package, compares newly created objects and table @@map declarations, closes both handles. It does not generate/edit SQL or touch application DBs.

```sh
pnpm --dir /tmp/proto-4 exec node prototype/check-runtime-schema.mjs
# HEAD exit0: 14 tables,10 indexes,zero ownership errors
```

`proto-4-pass.log`.

**Real historical falsification:** use pre-fix `4b8c990^` schema.sqlite.prisma and omit the `20260316000000_honker_tables` migration (exact replay patch retained). Now native queue bootstrap adds **9 tables + 5 indexes** absent from migration state, and all9 table model declarations are missing: **23 diagnostics**, exit1 (`proto-4-fail.log`). These are 14 unmanaged objects, not23 distinct objects.

```text
RUNTIME_SCHEMA_DRIFT table _honker_live ... absent from migrations
PRISMA_MODEL_MISSING _honker_live ... model ... with @@ignore
RUNTIME_SCHEMA_DRIFT index _honker_live_claim ... absent from migrations
... plus the remaining Honker objects
```

**Existing-test blind spot:** run the current four schema-parity tests on that same historical omission with no DB setup:

```sh
# Prototype-only package script: "prototype:parity":
# "vp test run --config prototype/vitest.config.ts"
pnpm --dir /tmp/proto-4 run prototype:parity
# exit0; 1 file/4 tests passed (proto-4-old-parity.log)
```

Minimal config is retained in `prototype-source/proto-4-parity.config.ts`; it includes only the parity test, omitting Varlock/server setup. A failed initial attempt to use unsupported `pnpm pkg` was replaced by a local Node package.json edit; no dependency install occurred.

**Proves:** model parity does not detect actual migration/runtime ownership loss; a cheap native integration guard does. **Bounds:** detects added tables/indexes and missing mapped models, not all column/default/index-definition drift, production upgrades, pg-boss schema ownership, or a canonical-schema generator. Production should compare normalized schema definitions and exercise fresh/upgrade/repeated-start paths via supported Prisma workflows. Preserve Honker's idempotent native bootstrap; require no unmanaged drift rather than banning inherent startup DDL.

## What was settled / what was not

Settled empirically: browser coverage has real current blind spots; consumer fixtures reject the wrong local dead-code premise; root emitted-runtime dependency ownership is checkable; ignored-schema parity can be green while native runtime changes the DB. All four checks reject **actual historical/current defects**, not only invented mutations. A packages→apps rule remains a sensible prospective guard but no real historic reverse-import violation was established, so it was not used as a supposedly proven repeat-fix prototype. No knip install or wholesale TypeScript project-reference migration is required for these results.

Not claimed: exhaustive downstream API compatibility, production-pruned boot, full database schema diff, Postgres native integration or browser row hit-testing. Those are explicit implementation acceptance gates, not human open questions or unmeasured promises.

## Cleanup

Worktrees and branches are deleted after retaining commit/check/replay patches and all logs. Main HEAD/status and `.taste` diff hash rechecked; final result appended below.

**Cleanup verified:** `/tmp/proto-1`…`/tmp/proto-4` removed with their four `audit/agent-architect-proto-*` branches. `git worktree list` now contains only the original checkout; main HEAD remains ecf8399. Final `git status --short` has only the pre-existing `.taste/security/taste.md` and `.taste/workflow/taste.md` modifications. Their diff SHA256 is unchanged (`5b02655e3d3d7eb4b0010ac0a85eadd9481af9e49a08131a0115d4279a2f9a87`). No push occurred. Supporting final state files: `final-head.txt`, `final-status.txt`, `final-worktrees.txt`, `final-taste-diff.sha256`.
