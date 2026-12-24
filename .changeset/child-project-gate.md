---
"groot": minor
---

Groot tests a sync before it releases one.

- `pnpm verify:static` has a "Child project" gate. It generates a child project in a temp folder, upgrades it to the working tree with `groot:sync`, and runs the child's static gates and every synced test. In a child project the gate is skipped.
- `tests/kit-consumers/**`, `tests/server/fixtures/**` and `tests/e2e/tsconfig.json` sync now. The synced gates and tests read them.
- `knip.config.ts` replaces `knip.json` and syncs, so `pnpm check:dead` knows which synced files are used. In a child it does not report unused exports of your `tests/server/helpers.ts`.
- `groot:sync` updates a file it did not sync before when your copy is one that groot once shipped. It used to report a conflict, or say nothing in a clone without `refs/groot/baseline`, such as CI. It lists each such file under "Old Copies". A copy with changes of your own stays, and is listed as a conflict, or as "Unconfirmed" where the sync cannot tell whether it is up to date.
- The synced tests run the kit on an app of their own (`tests/server/api/kit-app.ts`), so they no longer need the todo demo or your app's routes. Tests of your own pages go in `tests/client-app`, which never syncs.
- `groot:sync` writes an added dependency in sorted order in `package.json`. It went last, so `pnpm check` failed on the child's formatting after any sync that added one.
- The "Rule table" gate is skipped in a child project. Every lint rule comes from groot, so your `AGENTS.md` need not list them.

To upgrade a child project, sync twice, because the first sync still runs your old sync tool:

1. Run `pnpm groot:sync` and commit, or merge the PR that `groot-sync.yml` opens. `pnpm typecheck` and `pnpm typecheck:kit` can fail at this point, on old copies of `tests/kit-consumers/consumer.tsx` and `tests/server/fixtures/passkey.ts`.
2. Do the same again, or let the workflow open its next PR. It brings the paths that sync now, and both commands pass.
3. If you added entries to `knip.json`, move them to `knip.config.ts`. Then delete `knip.json`: nothing reads it.

Copies you did not change need nothing. If you changed one of these files, the second sync reports it as a conflict or as unconfirmed. Take groot's copy, then:

- `tests/kit-consumers/consumer.tsx` and `tests/kit-consumers/tsconfig.json` compile the kit's public API. Put code of your own in a project that your `typecheck:app` script names.
- `tests/server/checks/changesets-gate.test.ts`, `tests/server/checks/kit-exports.test.ts`, `tests/server/checks/typecheck-coverage.test.ts` and `tests/server/scripts/check-runtime-closure.test.ts` test groot's scripts. Move cases of your own to `tests/server/app`.

If you keep a synced file at an older groot version on purpose, check the "Old Copies" that the second sync lists. It keeps a file when your git history has a newer groot version of it. It cannot know about a file that was old from your first commit, and replaces it. Restore such a file after the sync, and later syncs leave it alone.

Your `tests/server/helpers.ts` stays yours. `tests/server/setup.ts` still needs `startWebApp` from `apps/web/src/server/app.ts` and `openDatabase` from `apps/web/src/server/db/node.ts`.
