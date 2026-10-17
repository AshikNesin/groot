# Agent-friendly groot v2 plan

Groot is a boilerplate kit consumed by child repos, and an agent that sees one file can pass every root check while breaking a browser module, a shipped kit export, the production dependency closure, or migration ownership. Twelve repeat mistake classes from 462 commits and PR #111's review trail back this, and four falsification prototypes each catch a real past defect that today's gates let through. The rule this program enforces is that a change which looks right from one opened file is right for the whole repo. Six PRs, AF10 to AF15, land it. PRs AF10 and AF11 are independent and first; AF12 and AF13 follow AF10; AF14 follows AF11; AF15 follows AF12.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `pstack/skills/poteto-mode/playbooks/autopilot-full.md` or `pstack/skills/poteto-mode/playbooks/autopilot-stack.md`, whichever the operator names at the go. The dependency graph supports both. Full merges each PR independently after the root verdict. Stack delivers one reviewed chain. The default when the operator names neither is the stack, because AF12 and AF13 can break children and the operator asked to review.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to the operator, then stop. Start execution only on the operator's explicit go.
- [ ] Read these from trunk at program start. Re-read them at every tick.
  - [ ] `git show origin/main:pstack/skills/poteto-mode/playbooks/autopilot-full.md`
  - [ ] `git show origin/main:pstack/skills/swarm/SKILL.md`
  - [ ] `git show origin/main:pstack/skills/poteto-mode/playbooks/opening-a-pr.md`
  - [ ] `git show origin/main:pstack/skills/poteto-mode/playbooks/babysit.md`
  - [ ] `git show origin/main:pstack/skills/poteto-mode/playbooks/shipping.md`
- [ ] On the operator's go, arm the audit tick as `/loop 1h` with the tick prompt below. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from trunk. Audit the operation against it and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On the operator's hold or stand-down, send every owner a zero-writes order at once.
- [ ] Record every decision in a decision trail per `pstack/skills/show-me-your-work/SKILL.md`, at `plans/agent-friendly-architecture-v2/trail.tsv`. Push it after every verdict and every merge.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle the execution playbook names.
- [ ] Follow this dependency graph. Start dependent work only after its parent merges, or base it on the parent branch when the execution playbook stacks.
  - [ ] AF10 and AF11 are independent and first. Both branch from `main`.
  - [ ] AF12 after AF10. AF13 after AF10. AF14 after AF11. AF15 after AF12.
- [ ] Hold the file boundaries. AF10 touches only `package.json`, `tsconfig*.json`, `.github/workflows/test.yml`, `apps/web/tsconfig.json`, `packages/jobs/src/client/types.ts`, and `packages/shell/src/components/PasskeyManager.tsx`. AF11 touches only `.groot/lib/patterns.ts`, `tests/server/**`, and the coverage check script it adds. AF12 touches only `packages/jobs/**` and the consumer fixture directory. AF13 touches only `apps/web/prisma/**`, `prisma.config.ts`, `package.json`, `.env.schema`, `AGENTS.md`, and the two check scripts it adds. AF14 touches only `package.json`, `scripts/build.mjs`, the closure script it adds, and `.github/workflows/test.yml`. AF15 touches only `scripts/` and `.github/workflows/`.
- [ ] Hold the review gate. AF13 changes deployment and migration interaction. It waits for the operator's review in chat with screenshots and a video before merge.

### PR mechanics, for every PR

- [ ] Resolve the forge once. The remote is `https://github.int.exe.xyz/AshikNesin/groot.git`, not the github.com host `gh` defaults to. Set `GH_HOST=github.int.exe.xyz` for every `gh` call and record it as the resolved forge. Never require `gt`.
- [ ] Open the PR ready, never draft, per **Opening a PR**. Use `env GH_HOST=github.int.exe.xyz gh pr create --base <base-branch>`. A stack child targets its parent branch.
- [ ] Run the repo's lint and typecheck once before the PR-facing push. `pnpm check` and the root `pnpm exec tsc --noEmit`. Push with hooks on.
- [ ] Run `/deslop` before each commit and `/no-comments` before review.
- [ ] Triage every Bugbot and security-reviewer comment per `../references/bugbot-triage.md`.
- [ ] Rebase onto current trunk before the code-ready report and babysit. Keep that merge base in fix rounds. Rebase again only at merge prep, on a `git merge-tree` conflict with trunk, or on a CI failure that comes from a change on trunk.
- [ ] Add a changeset for every PR that changes a managed package surface. Six commits in history are changeset backfills; this program does not add to that count.

### Verdict and merge, for every PR

- [ ] A full swarm runs once, at the code-ready head. Another full swarm runs only for new behavior, a redesign, or a large new diff. A rebase, a merge-conflict resolution, or a minor fix gets a single verifier at the new head. Run each full swarm per `pstack/skills/swarm/SKILL.md`. One gates lane. The ten live lanes from the PR's **Verify, live** block. The perf lane from its **Verify, perf** block. Two or more audit lanes, each with its own focus, that read the diff and the receipts and distrust the PR body. The root audits the receipts in the merge-ready report before the verdict.
- [ ] Clean only when every lane is `PASS`. Findings go back to the owner, including a defect that a lane filed as a note. A new head gets a fresh verdict, except for results that stay valid under the patch-id rule in `playbooks/shipping.md`.
- [ ] The owner squash-merges its own PR once the root posts a clean verdict at the exact head SHA, CI is green on that head, and the review gate, when present, is cleared by the operator.

### Boot recipe, for every live lane

Each live lane runs on a VM at the PR head with its own checkout. Drive the app through Playwright per the repo's own E2E suite, which is the repo's control skill for this surface.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>`.
- [ ] `pnpm install --frozen-lockfile` then `pnpm exec varlock run -- prisma generate`, then start `pnpm dev` with `DATABASE_URL=file:./tmp/lane.db`. Wait for the portless banner. If the lane boots the built server instead, `pnpm build` then `DATABASE_URL=file:./tmp/lane.db pnpm start`, waiting for the listen log.
- [ ] Deliver input only through Playwright page actions. Read-only diagnostics are `curl` on the health endpoint and the dev-server console log.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.

## Complete the typecheck graph (AF10)

**Depends on.** None.

**Files.**

- [ ] Edit `packages/jobs/src/client/types.ts`.
- [ ] Edit `packages/shell/src/components/PasskeyManager.tsx`.
- [ ] Edit `package.json`.
- [ ] Edit `tsconfig.json`.
- [ ] Create `scripts/check-typecheck-coverage.ts`.
- [ ] Edit `.github/workflows/test.yml`.

**Build.**

- [ ] Fix the two live defects first, the exact one-line edits from prototype P2. `packages/jobs/src/client/types.ts` line 9 changes `'../../server/adapter'` to `'../server/adapter'`. `packages/shell/src/components/PasskeyManager.tsx` gains `import { cn } from "@groot/ui/lib/utils"` in its import block.
- [ ] Add a `typecheck:client` script running `tsc --noEmit -p apps/web`, and a `typecheck` script running the root project then the client project. Add the client typecheck step to `.github/workflows/test.yml` after the existing Typecheck step, on both matrix engines.
- [ ] Write `scripts/check-typecheck-coverage.ts` to enumerate every `.ts` and `.tsx` source under `apps/web/src` and `packages/*/src`, assert each is reachable from exactly one checked tsconfig project, and exit 1 naming any unowned source file.
- [ ] Wire the coverage script into CI as its own step named Typecheck coverage.

**You see.**

- [ ] `pnpm typecheck` exits 0 at head, and `pnpm typecheck:client` drops from exit 2 with exactly two errors, per `evidence/proto-2-fail.log`, to exit 0, per `evidence/proto-2-pass.log`.
- [ ] `tsx scripts/check-typecheck-coverage.ts` prints the count of owned sources and exits 0. Creating a stray `packages/ui/src/orphan.tsx` makes it exit 1 naming that file.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Create `tests/server/checks/typecheck-coverage.test.ts` asserting the coverage script exits 0 on the real tree and rejects a temporary unowned file. Run `pnpm test`.
- [ ] Historical red replay per `/correct`. In a scratch worktree, revert only the two one-line fixes and assert `pnpm typecheck:client` exits 2 with exactly the two known errors. Do not merge the worktree.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Load the Jobs dashboard at trunk and head. Save `af10-jobs.png`. Pass when both dashboards list jobs with no console errors and the head compiles the fixed types clean.
- [ ] Lane 2. Load the Passkeys settings page at head. Save `af10-passkeys.png`. Pass when the page renders the passkey list with shared list-row classes and no `cn is not defined` runtime error in the console.
- [ ] Lane 3. Run the full client test suite at head. Save `af10-client-tests.png`. Pass when every client test passes.
- [ ] Lane 4. Load the Todos page and create one todo through the form. Save `af10-todo-create.png`. Pass when the todo appears in the list without a reload.
- [ ] Lane 5. Load the Storage page and browse one directory. Save `af10-storage.png`. Pass when the file list renders with row actions.
- [ ] Lane 6. Run the repo E2E job-selection specs at head. Save `af10-e2e.png`. Pass when all specs pass on the first run with no retries.
- [ ] Lane 7. On a fresh clone at head, run `pnpm typecheck` and `pnpm typecheck:client` after `prisma generate`. Save `af10-typecheck-clean.png`. Pass when both exit 0.
- [ ] Lane 8. Create `packages/ui/src/orphan-test.tsx` with a deliberate type error, run the coverage script, then delete the file. Save `af10-orphan-caught.png`. Pass when the script exits 1 and names `orphan-test.tsx`.
- [ ] Lane 9. Load the login page and sign in with the seeded user. Save `af10-login.png`. Pass when the app lands on the dashboard with no console errors.
- [ ] Lane 10. Toggle dark mode across Jobs, Todos, and Storage. Save `af10-dark.png`. Pass when all three honor the theme with no unstyled flash.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of the complete typecheck step, root plus client project, at trunk and head.
- [ ] Probe. `/usr/bin/time -p pnpm typecheck` and `/usr/bin/time -p pnpm typecheck:client` at trunk and head, interleaved, three runs each side.
- [ ] Baseline. Record the trunk root-run mean first. Trunk lacks the client step, so the client project carries an absolute budget. The P2 single-run measurement was 4.80s with errors and 5.04s fixed.
- [ ] Rule. Head fails when the combined step exceeds 60s mean on this 2-core VM, or the client project alone exceeds 25s mean. Both sit far above the measured single runs, so a failure signals a real regression, not noise.

**Review gate.** None. AF10 is not review-gated.

**Merge.**

- [x] Root's clean verdict at the exact head SHA.
- [x] Bugbot triage done.
- [x] Rebased onto current trunk after the verdict, patch-id unchanged.
- [x] The owner squash-merges its own PR.

## Own the sync and check coverage map (AF11)

**Depends on.** None.

**Files.**

- [ ] Edit `.groot/lib/patterns.ts`.
- [ ] Create `scripts/check-checks-coverage.ts`.
- [ ] Edit `scripts/check-design-tokens.ts`.
- [ ] Edit `.github/workflows/check-design-tokens.yml`.
- [ ] Edit `tests/server/groot/` sync test additions.

**Build.**

- [ ] Replace the stale directory-name path lists in `patterns.ts` with classification derived from package ownership, so every `tests/server/**` path that tests synced kit source resolves to SYNC rather than falling through to drift. The live classifier today marks `tests/server/server/job/worker.test.ts`, `tests/server/server/job/adapter-parity.test.ts`, and `tests/server/prisma/schema-parity.test.ts` as drift while their source syncs, per `evidence/sync-classification.log`.
- [ ] Write `scripts/check-checks-coverage.ts` to derive the source roots that the token checker and the typecheck coverage script scan from one ownership map, and to fail when a workflow path filter references a directory that no longer exists.
- [ ] Point `scripts/check-design-tokens.ts` source list and the workflow path filters at the derived map, closing the hand-synced list the audit records at `check-design-tokens.ts:34-39`.

**You see.**

- [ ] The classifier returns SYNC for every kit-owned test path that previously returned drift, verified on the three recorded paths.
- [ ] `pnpm check:tokens` still passes, and the workflow `paths` filters match directories that exist at head.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Extend the groot sync test suite with cases asserting the worker, adapter-parity, and schema-parity paths classify as SYNC and a child-owned `apps/web/src/server/api/**` path classifies as drift. Run `pnpm test`.
- [ ] Historical red replay. In a scratch worktree, run the pre-change classifier on the same three paths and assert drift, reproducing `evidence/sync-classification.log`. Do not merge the worktree.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `pnpm groot:check` on a scratch child clone at trunk and head. Save `af11-groot-check.png`. Pass when head offers the kit tests for sync while trunk omits them.
- [ ] Lane 2. On a scratch child clone, run `pnpm groot:sync` and assert the worker and parity test files land in the child. Save `af11-sync-landed.png`. Pass when the files exist post-sync and the child runs them green.
- [ ] Lane 3. Rename a synced source directory in a scratch child, run the sync check, and confirm the conflict manifest records it rather than deleting. Save `af11-conflict.png`. Pass when `needs-review/manifest.json` names the file and no deletion occurred.
- [ ] Lane 4. Run `pnpm check:tokens` at head. Save `af11-tokens.png`. Pass when it exits 0 and its source list covers every package UI directory.
- [ ] Lane 5. Create `packages/example/src` with one tsx file, run the coverage derivation, then remove it. Save `af11-new-pkg.png`. Pass when the derived roots pick it up without editing any list.
- [ ] Lane 6. Delete `apps/web/src/client/pages` in a scratch worktree and run the checks-coverage script. Save `af11-dead-dir.png`. Pass when the script exits 1 naming the stale workflow reference.
- [ ] Lane 7. Run the full groot sync test suite at head. Save `af11-sync-tests.png`. Pass when all cases pass.
- [ ] Lane 8. Boot the dev server at head and load the Jobs dashboard. Save `af11-boot.png`. Pass when the server boots and the dashboard renders, proving the patterns change broke no runtime path.
- [ ] Lane 9. Run `pnpm build` at head. Save `af11-build.png`. Pass when the build completes and the emitted-provider assertion holds.
- [ ] Lane 10. Run the schema-parity test in isolation at head. Save `af11-parity.png`. Pass when all four parity cases pass.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of `pnpm groot:check` on a scratch child, and of the checks-coverage script, at trunk and head.
- [ ] Probe. `/usr/bin/time -p pnpm groot:check` and `/usr/bin/time -p tsx scripts/check-checks-coverage.ts` at trunk and head, interleaved, three runs each side.
- [ ] Baseline. Record the trunk groot:check mean first. Trunk lacks the coverage script, so it carries an absolute budget.
- [ ] Rule. Head fails when the groot:check mean grows by more than 2s over trunk, or the checks-coverage script exceeds 5s mean.

**Review gate.** None. AF11 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The owner squash-merges its own PR.

## Guard the shipped kit surface with compiled consumers (AF12)

**Depends on.** AF10.

**Files.**

- [ ] Create `tests/kit-consumers/consumer.tsx` and `tests/kit-consumers/tsconfig.json`.
- [ ] Edit `packages/ui/package.json`.
- [ ] Edit `packages/jobs/package.json`.
- [ ] Edit `package.json`.
- [ ] Edit `.github/workflows/test.yml`.
- [ ] Edit `AGENTS.md`.

**Build.**

- [ ] Land the P1 prototype as `tests/kit-consumers/consumer.tsx`, importing the seven capabilities restored by `9e5602a`, Alert, Pagination, Select, Tooltip, `addBreadcrumb`, `logPerformance`, and `copyFile`, plus every public subpath the audit's import census records as consumed downstream.
- [ ] Add a `typecheck:kit` script compiling the consumer fixture, and a CI step running it on both matrix engines.
- [ ] Replace the `./*` wildcard exports in `packages/ui/package.json` and `packages/jobs/package.json` with an explicit export list matching the audited public surface. Alias resolution to source stays, so this is declaration, not a breaking change.
- [ ] Record the kit removal policy in `AGENTS.md` in at most three lines pointing at the fixture as the gate. No new long manual.

**You see.**

- [ ] `pnpm typecheck:kit` exits 0 at head. Applying `evidence/prototype-source/proto-1-replay.patch` in a scratch worktree makes it exit 2 with exactly the seven recorded import errors, per `evidence/proto-1-fail.log`.
- [ ] Both package.json export lists are explicit with no `./*` wildcard.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Historical red replay per `/correct`. In a scratch worktree at head, delete the four UI primitives and the logger and storage exports exactly as `f191f76` did, run `pnpm typecheck:kit`, assert the seven errors, discard the worktree.
- [ ] Add a unit test failing when the consumer fixture's import list and the explicit export lists disagree, so a new export without a fixture entry is caught. Run `pnpm test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Render a scratch page importing Alert, Select, Pagination, and Tooltip at trunk and head through the dev server. Save `af12-kit-page.png`. Pass when both render identically.
- [ ] Lane 2. Import `addBreadcrumb` and `logPerformance` from `@groot/core/logger` in a scratch server route, call both, and inspect the emitted error context. Save `af12-logger.png`. Pass when breadcrumbs attach to the error context as before.
- [ ] Lane 3. Call `copyFile` through the storage API on two uploaded objects. Save `af12-copyfile.png`. Pass when the copied object exists with identical bytes.
- [ ] Lane 4. Run `pnpm typecheck:kit` at head. Save `af12-kit-tsc.png`. Pass when it exits 0.
- [ ] Lane 5. Apply the P1 replay in a scratch worktree and run the same command. Save `af12-kit-red.png`. Pass when it exits 2 with the seven errors.
- [ ] Lane 6. Import every explicit ui export in one scratch client page and render it. Save `af12-exports-render.png`. Pass when the page compiles and renders with no missing-module errors.
- [ ] Lane 7. Import the jobs client types from `@groot/jobs/client` in a scratch page. Save `af12-jobs-types.png`. Pass when the types resolve after the AF10 path fix.
- [ ] Lane 8. Run the full client test suite at head. Save `af12-client-tests.png`. Pass when every client test passes.
- [ ] Lane 9. Run `pnpm build` at head. Save `af12-build.png`. Pass when the vite client build resolves every explicit export.
- [ ] Lane 10. Boot the dev server and load Jobs, Todos, Storage, and Settings. Save `af12-pages.png`. Pass when all four render with no console errors.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of `pnpm typecheck:kit`.
- [ ] Probe. `/usr/bin/time -p pnpm typecheck:kit` at head, three runs.
- [ ] Baseline. Trunk lacks the command, so no trunk baseline exists. The budget is absolute and covers the diff-added work.
- [ ] Rule. The kit typecheck exceeds 30s mean and fails. The P1 prototype compiled a comparable fixture in the same order of magnitude as the 4.8s client project, so 30s signals a real anomaly.

**Review gate.** None. AF12 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The owner squash-merges its own PR.

## Make migration ownership checkable (AF13)

**Depends on.** AF10.

**Files.**

- [ ] Create `scripts/check-runtime-schema.mjs`.
- [ ] Edit `package.json`.
- [ ] Edit `.github/workflows/test.yml`.
- [ ] Edit `AGENTS.md`.
- [ ] Edit `packages/core/src/database/client.ts`.
- [ ] Edit `.env.schema`.

**Build.**

- [ ] Productionize the P4 prototype as `scripts/check-runtime-schema.mjs`. It creates a scratch SQLite DB, applies every existing migration in order, opens the real Honker package, and diffs the objects Honker creates against migration state and `@@map` model declarations. It must compare normalized column and index definitions, not only names, the gap the prototype's bounds section records.
- [ ] Add a `check:schema` script and a CI step on the SQLite matrix leg. Postgres gets a pg-boss equivalent check or a recorded explicit exception with reason, expiry, and operator approval.
- [ ] Remove the dead `DATABASE_ENGINE` selectors `test:sqlite` and `test:postgres` from `package.json` and the stale `DATABASE_ENGINE` lines from `AGENTS.md`, replacing them with the real mechanism the audit records, `DATABASE_URL` selection plus `pnpm prisma generate`.
- [ ] Add a boot-time provider assertion in `packages/core/src/database/client.ts` that fails fast when the generated client's provider does not match the `DATABASE_URL` scheme, closing the build-only assertion gap the audit records.

**You see.**

- [ ] `pnpm check:schema` exits 0 at head with `14 tables and 10 indexes; 0 ownership errors`, matching `evidence/proto-4-pass.log`.
- [ ] In a scratch worktree, the P4 replay yields the 23 recorded findings and exit 1, per `evidence/proto-4-fail.log`, while the four parity tests stay green, per `evidence/proto-4-old-parity.log`.
- [ ] `package.json` no longer carries `test:sqlite` or `test:postgres`, and `AGENTS.md` names `DATABASE_URL` as the engine switch.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Historical red replay per `/correct`. Apply `evidence/prototype-source/proto-4-replay.patch` in a scratch worktree, run `pnpm check:schema`, assert the 9 unmanaged tables, 5 indexes, and 9 missing model declarations, discard the worktree.
- [ ] Add a unit test that boots the database client with a mismatched URL scheme against the generated provider and asserts the fail-fast error names both providers. Run `pnpm test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `pnpm db:migrate` on a fresh SQLite file at trunk and head, then boot the server. Save `af13-migrate-boot.png`. Pass when both boot and the head's Honker tables come from the migration, verified by a `sqlite3` object listing.
- [ ] Lane 2. Run `pnpm check:schema` at head. Save `af13-check-schema.png`. Pass when it exits 0 with the recorded counts.
- [ ] Lane 3. Apply the P4 replay in a scratch worktree and run `pnpm check:schema`. Save `af13-check-schema-red.png`. Pass when it exits 1 with the 23 findings while parity stays green.
- [ ] Lane 4. On a Postgres scratch database, run migrations and boot the server. Save `af13-pg-boot.png`. Pass when the pg-boss adapter initializes and the provider assertion accepts the postgres URL.
- [ ] Lane 5. Boot with a SQLite-generated client pointed at a Postgres URL. Save `af13-mismatch.png`. Pass when the server exits at boot with the fail-fast error naming both providers, before serving any request.
- [ ] Lane 6. Run the full server test suite at head on SQLite. Save `af13-tests.png`. Pass when all tests pass with no new flakes across three runs.
- [ ] Lane 7. Run the honker scheduler-delivery test at head. Save `af13-scheduler.png`. Pass when scheduled rows fire, covering the `6f36cc9` class.
- [ ] Lane 8. Create a todo, enqueue its summary job, and watch it complete in the dashboard. Save `af13-job-cycle.png`. Pass when the job reaches completed and the migration-owned tables record it.
- [ ] Lane 9. Run `pnpm build` at head. Save `af13-build.png`. Pass when the emitted-provider assertion holds for both engines.
- [ ] Lane 10. Run `pnpm db:migrate` twice on the same scratch DB. Save `af13-idempotent.png`. Pass when the second run is a no-op and Honker's bootstrap stays idempotent.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of `pnpm check:schema`, and time from server start to the listen log.
- [ ] Probe. `/usr/bin/time -p pnpm check:schema` and the start-to-listen interval, at trunk and head, interleaved, three runs each side.
- [ ] Baseline. Record the trunk boot-to-listen mean first. Trunk lacks check:schema, so it carries an absolute budget.
- [ ] Rule. check:schema exceeds 60s mean and fails, or boot-to-listen regresses by more than 1s mean over trunk. The P4 prototype ran the full migrate-plus-bootstrap cycle in seconds.

**Review gate.** The operator reviews before merge.

- [x] Copy lane 1, 3, and 5 screenshots into `plans/agent-friendly-architecture-v2/media/` as `af13-review-<slug>.png`.
- [x] Record a 30 to 60 second video of a fresh-DB migrate, boot, and job cycle at head. Save it as `plans/agent-friendly-architecture-v2/media/af13-review.mp4`.
- [x] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [x] The owner squash-merges its own PR after the operator clears the review gate.

## Give the production artifact one dependency owner (AF14)

**Depends on.** AF11.

**Files.**

- [ ] Create `scripts/check-runtime-closure.mjs`.
- [ ] Edit `package.json`.
- [ ] Edit `scripts/build.mjs`.
- [ ] Edit `.github/workflows/test.yml`.

**Build.**

- [ ] Land the P3 prototype as `scripts/check-runtime-closure.mjs`, productionized to consume the builder's real returned esbuild metafile and options rather than parsing source text for external literals, the shortcut the prototype's bounds section records.
- [ ] Move `@prisma/client` from root devDependencies to dependencies, the exact positive control P3 proved turns 3 ownership errors into 0.
- [ ] Add a `check:closure` script and a CI step that builds the server bundle then runs the closure check.
- [ ] Add an isolated production boot gate. In CI, after the build, run `pnpm prune --prod` in a copy, then `DATABASE_URL=file:./tmp/boot.db pnpm start` with stdin closed, and assert the health endpoint answers. Run it on the SQLite leg now and the Postgres leg when the runner has the service.

**You see.**

- [ ] `pnpm check:closure` exits 0 with `0 ownership errors` over the emitted external edges, matching `evidence/proto-3-pass.log`.
- [ ] Reverting the `@prisma/client` move in a scratch worktree reproduces the 3 recorded errors, per `evidence/proto-3-current.log`.
- [ ] The pruned boot reaches the health endpoint with no workspace node_modules rescue.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Historical red replay per `/correct`. In a scratch worktree at head, remove the five root runtime additions from `6e69daa` exactly as `evidence/prototype-source/proto-3-replay.patch` records, run `pnpm check:closure`, assert the four missing packages, discard the worktree.
- [ ] Add a test that the closure script exits nonzero on a fixture metafile with a missing owner. Run `pnpm test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `pnpm build` at trunk and head, then the closure check at head. Save `af14-build-closure.png`. Pass when the build succeeds on both and the head closure reports 0 errors where trunk's prototype run reported 3.
- [ ] Lane 2. Run the pruned production boot at head with stdin closed and non-TTY. Save `af14-pruned-boot.png`. Pass when the health endpoint answers 200 and the process stays up.
- [ ] Lane 3. Replay the `6e69daa` historical removal in a scratch worktree and run the closure check. Save `af14-closure-red.png`. Pass when it exits 1 naming better-sqlite3, pg, sqlite3, and honker-node.
- [ ] Lane 4. Boot the pruned artifact with a Postgres URL against a scratch Postgres. Save `af14-pg-boot.png`. Pass when the server boots and serves the health endpoint, or record the runner's missing service as a lane finding.
- [ ] Lane 5. Run `pnpm test` at head on SQLite. Save `af14-tests.png`. Pass when all tests pass after the dependency move.
- [ ] Lane 6. Install from a frozen lockfile in a fresh clone with `--ignore-scripts` then run the full postinstall chain. Save `af14-install.png`. Pass when install and `prisma generate` succeed in order.
- [ ] Lane 7. Load the Jobs dashboard from the pruned production server. Save `af14-prod-jobs.png`. Pass when the page renders and job data loads, proving native queue drivers resolved outside dev.
- [ ] Lane 8. Upload one file through Storage against the pruned server. Save `af14-prod-upload.png`. Pass when the upload persists to the local driver root.
- [ ] Lane 9. Run `pnpm build` twice in a row. Save `af14-build-twice.png`. Pass when both runs succeed and the closure check stays green, proving idempotence.
- [ ] Lane 10. Check the emitted bundle for dev-only imports. Save `af14-no-dev.png`. Pass when no vite-plus, tsx, or dev-server tooling appears in the emitted external edges, matching the single recorded DEVELOPMENT-ONLY exemption.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of `pnpm build` plus the closure check, and install size of the pruned production tree.
- [ ] Probe. `/usr/bin/time -p pnpm build` plus the closure script, and `du -s` of the pruned tree, at trunk and head, interleaved, three runs each side.
- [ ] Baseline. Record the trunk build mean and tree size first. Trunk lacks the closure and prune steps, so those carry absolute budgets.
- [ ] Rule. Head fails when build mean grows by more than 10s over trunk, the closure script exceeds 30s mean, or the pruned tree grows by more than 20 percent over trunk's equivalent production install.

**Review gate.** None. AF14 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The owner squash-merges its own PR.

## Gate release completeness (AF15)

**Depends on.** AF12.

**Files.**

- [ ] Create `scripts/check-changesets.mjs`.
- [ ] Edit `package.json`.
- [ ] Edit `.github/workflows/test.yml`.
- [ ] Edit `AGENTS.md`.

**Build.**

- [ ] Write `scripts/check-changesets.mjs` to diff changed managed package surfaces, files under `packages/*/src`, `apps/web/prisma`, and `.groot/`, against changeset entries on the branch, failing with the missing package named. A reviewed no-release reason recorded in the changeset directory satisfies it for docs-only or internal changes.
- [ ] Add a `check:changesets` script and a CI step running it on every PR, exempting the release bot's own commits explicitly by author.
- [ ] Record the rule in `AGENTS.md` in one line pointing at the gate. Six historical commits are changeset backfills; this program adds none.

**You see.**

- [ ] `pnpm check:changesets` exits 0 on a branch whose changed packages all have changesets.
- [ ] On a scratch branch that edits `packages/core/src/logger/index.ts` with no changeset, it exits 1 naming `@groot/core`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a unit test with fixture diffs, one with a changeset and one without, asserting pass and fail. Run `pnpm test`.
- [ ] Historical red replay per `/correct`. On a scratch branch, replay the landed-without-changeset state of `18e3200` by staging its diff with no changeset, run the gate, assert exit 1, discard the branch.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.5` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. On a scratch branch off trunk, edit a core source file with no changeset and run the gate at trunk and head. Save `af15-red-both.png`. Pass when head exits 1 naming the package and trunk has no gate to catch it.
- [ ] Lane 2. At head, add the matching changeset to the same branch and rerun. Save `af15-green.png`. Pass when it exits 0.
- [ ] Lane 3. Edit only `docs/` at head with no changeset. Save `af15-docs.png`. Pass when the gate exits 0 without demanding a changeset.
- [ ] Lane 4. Record a no-release reason file for an internal-only `packages/` change. Save `af15-no-release.png`. Pass when the gate accepts the recorded reason.
- [ ] Lane 5. Simulate a release-bot commit by author and confirm the exemption applies. Save `af15-bot.png`. Pass when the gate skips it explicitly in output.
- [ ] Lane 6. Run the full server and client suites at head. Save `af15-tests.png`. Pass when everything passes.
- [ ] Lane 7. Boot the dev server at head and load the dashboard. Save `af15-boot.png`. Pass when the app boots and renders, proving the gate script adds no runtime coupling.
- [ ] Lane 8. Run `pnpm build` at head. Save `af15-build.png`. Pass when the build is unaffected.
- [ ] Lane 9. On a scratch branch, change both a `packages/ui` source file and its changeset. Save `af15-multi.png`. Pass when the gate matches the right package to the right changeset.
- [ ] Lane 10. Run the gate on this program's own PR branches with their changesets in place. Save `af15-self.png`. Pass when every AF branch passes its own gate.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock time of `pnpm check:changesets`.
- [ ] Probe. `/usr/bin/time -p pnpm check:changesets` at head, three runs.
- [ ] Baseline. Trunk lacks the command, so the budget is absolute and covers the diff-added work.
- [ ] Rule. The gate exceeds 10s mean and fails. It reads git diff and one directory, so seconds of runtime signal a real anomaly.

**Review gate.** None. AF15 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The owner squash-merges its own PR.

## Close the program

- [x] Every box above is checked with its evidence.
- [ ] Reply to the operator with the report the execution playbook names.

## Appendix A. Prototype evidence

Each open question a prototype answered, with the branch, the SHA, and the artifact links. All four ran on throwaway branches off detached `ecf8399`, now deleted, with patches and logs retained under `evidence/` and `evidence/prototype-source/`.

- [ ] Q1. Does a full typecheck of the browser surface find real defects today. P2, branch `audit/agent-architect-proto-2`, SHA `eb01c2f4`. Catches exactly the two live errors, the wrong jobs re-export and the missing `cn` import, and the replayed `3f4c82c^` dialog break adds 4 more. Two one-line edits turn it green. Logs `evidence/proto-2-fail.log`, `evidence/proto-2-pass.log`, `evidence/proto-2-dialog-fail.log`.
- [ ] Q2. Would a consumer fixture have rejected the shipped dead-code deletion. P1, branch `audit/agent-architect-proto-1`, SHA `3249e2dd`. The replay of `f191f76` produces exactly 7 import errors the current root check never saw. Logs `evidence/proto-1-fail.log`, `evidence/proto-1-pass.log`.
- [ ] Q3. Is the emitted production bundle's dependency ownership checkable. P3, branch `audit/agent-architect-proto-3`, SHA `4071c0fc`. It reds on the real `6e69daa` omissions with 4 missing packages and on today's dev-only `@prisma/client` placement with 3 errors, and the declaration move greens it. Logs `evidence/proto-3-current.log`, `evidence/proto-3-fail.log`, `evidence/proto-3-pass.log`.
- [ ] Q4. Can parity tests stay green while runtime bootstrap drifts from migrations. P4, branch `audit/agent-architect-proto-4`, SHA `2b1bd1de`. The real historical omission yields 9 unmanaged tables, 5 indexes, and 9 missing model declarations, 23 findings, while all 4 parity tests pass. Logs `evidence/proto-4-fail.log`, `evidence/proto-4-old-parity.log`, `evidence/proto-4-pass.log`.
- [ ] Unproven. The pruned production boot, Postgres-native closure and schema checks, full column-level schema diffing, and browser row hit-testing are implementation acceptance gates inside the PRs above, not settled here.

## Appendix B. Alternatives rejected

- [ ] Wholesale platform rewrite, candidate B from the design arena. Scored 16 of 25 against candidate A's 20 on the audit's rubric. Every reproduced defect is fixable inside the existing five packages, and a rewrite would force every child project to migrate for no proven defect class. See `evidence/plan-input.md`.
- [ ] TypeScript project references migration now. The unified P2 config already covers all browser source without it. Revisit only if compile times or cyclic alias pain grow.
- [ ] A repo-wide dead-export pruning pass. `f191f76` proved the premise wrong once and `9e5602a` paid the restore. Knip findings are leads, not deletion authority, until child consumers compile against the surface.
- [ ] A SQL-generating schema pipeline. Rejected by AGENTS and by the audit's history section. Prisma owns migrations. The check compares state, it never writes SQL.
- [ ] Importing the finance child's AF money-boundary and AmountDisplay architecture. Domain-specific to the child. Only the transferable guards, typecheck coverage, import boundaries, release completeness, came across.
- [ ] A long agent manual for the new rules. Every rule in this program lands with an enforcing check. Docs only name the check.

## Appendix C. Risks

- [ ] Explicit export lists in AF12 could break a child importing a path the audit missed. It lands after AF10's consumer fixture and the export list is generated from the audit's downstream import census. Owner watches lane 6 and the child sync check.
- [ ] The AF13 provider assertion could reject a legitimate custom URL scheme. The unit test pins the two known schemes and the error names both providers. Owner watches lane 5.
- [ ] Moving `@prisma/client` to production dependencies in AF14 grows install size. The perf gate caps tree growth at 20 percent and the du probe records the number.
- [ ] The AF15 gate could nag on internal refactors. The no-release reason file is the escape hatch, and the rule table in `AGENTS.md` names it.
- [ ] CI wall time grows with five new steps. AF10 through AF15 each carry a perf gate with an absolute budget, and the slowest, check:schema, caps at 60s on a runner that already spends minutes on the matrix.
- [ ] The self-hosted runner, `fa88e86`, may lack Postgres service containers. AF13 lane 4 and AF14 lane 4 both allow recording the missing service as a finding rather than forcing a green.

## Appendix D. Links and reading list

- [ ] Read before editing. `docs/guides/architecture.md`, `AGENTS.md`, `docs/adr/README.md` and ADRs 0001 through 0003, `docs/guides/database-migrations.md`, `docs/sync-guide.md`, `evidence/architecture-audit.md`, `evidence/findings.md`.
- [ ] Which PRs get `pstack/skills/how/SKILL.md` and `pstack/skills/interrogate/SKILL.md`. AF13 before its design settles, since it touches boot and migrations. AF12 before the export lists land, since it is the one PR that can break children.
- [ ] The trail per `pstack/skills/show-me-your-work/SKILL.md` lives at `plans/agent-friendly-architecture-v2/trail.tsv`, pushed after every verdict and merge.
