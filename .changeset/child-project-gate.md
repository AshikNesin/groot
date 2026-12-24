---
"groot": minor
---

Groot tests a sync before it releases one.

- `pnpm verify:static` has a "Child project" gate. It generates a child project in a temp folder, syncs the working tree into it with `groot:sync`, and runs the child's static gates and every synced test. In a child project the gate is skipped.
- `knip.json`, `tests/kit-consumers/**`, `tests/server/fixtures/**` and `tests/e2e/tsconfig.json` sync now. The synced gates and tests read them.
- The synced tests run the kit on an app of their own (`tests/server/api/kit-app.ts`), so they no longer need the todo demo or your app's routes.
- `groot:sync` writes an added dependency in sorted order in `package.json`. It went last, so `pnpm check` failed on the child's formatting after any sync that added one.
- The "Rule table" gate is skipped in a child project. Every lint rule comes from groot, so your `AGENTS.md` need not list them.

To upgrade a child project, sync twice. The first sync brings the new `.groot/lib/patterns.ts`, and only then does the second bring the four newly synced paths. If your copy of one of them conflicts, take groot's and add your own entries back. Your `tests/server/helpers.ts` stays yours; `tests/server/setup.ts` still needs `startWebApp` from `apps/web/src/server/app.ts` and `openDatabase` from `apps/web/src/server/db/node.ts`.
