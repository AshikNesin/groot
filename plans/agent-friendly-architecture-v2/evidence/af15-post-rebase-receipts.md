AF15 red-first receipts re-run at 20e634c (post-rebase head) — 2026-10-17T18:2xZ
Gate commits rebased 734b946/1cb8da9/20dbdec -> f828409/e0de5ad/1d9f0bf (patch-equivalent on gate files); truthfulness fix 20e634c.

1. Exports-map red (manifest watch). Detached worktree at 20e634c; scratch commit adds
   packages/core/package.json exports["./feature-flags"]; no changeset.
   $ node scripts/check-changesets.mjs --root /tmp/af15-verify --base 1d9f0bf
   changesets: missing changeset for @groot/core
   changed managed files:
   packages/core/package.json
   exit=1
   With a matching changeset (--- "@groot/core": patch ---) committed:
   changesets: @groot/core covered exit=0

2. Version-only bump passes the field filter. Detached worktree at 20e634c; scratch
   commit bumps packages/core/package.json version only (human author).
   changesets: no managed package surface changed; nothing to cover exit=0

3. Historical replay of the f191f76 simplification pass, tree at 18e3200, base f191f76^:
   backfill changesets removed from the tree -> gate red, naming the exact four kits
   and the 35 managed files (matches af15-replay-red.log from 734b946 era):
   changesets: missing changeset for @groot/core, @groot/jobs, @groot/shell, @groot/ui exit=1
   backfill present (18e3200 tree restored):
   changesets: @groot/core, @groot/jobs, @groot/shell, @groot/ui covered exit=0

4. Cumulative ancestry vs origin/main at 20e634c (the substantive check):
   changesets: @groot/jobs, @groot/shell, @groot/ui covered exit=0
   Package-name derivation: AF10 slice bd2a82a touches packages/{jobs,shell,ui}/src;
   18a0c7f touches scripts/ tests/ .changeset only — not managed prefixes, adds no
   obligation; AF12 slice a4f81a0 touches packages/{jobs,ui}/package.json exports
   (field-relevant) covered by af12-kit-consumers.md naming both; no apps/web/prisma
   or .groot change in the ancestry, so "groot" is extra coverage, not a requirement.
   No gate-vs-changeset disagreement at this head.
