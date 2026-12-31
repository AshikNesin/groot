# Split modules that held several jobs

Internal refactor. No behaviour, route, schema or exported name changes, so
nothing a child project imports is different and no version moves.

- `@groot/ai`: `providers.ts`, `discovery.ts` and `openai-compat.ts` hand their
  second jobs to sibling modules that no `exports` entry names.
- `@groot/core`, `@groot/shell`, `@groot/ui`: the logger's scrubber and
  breadcrumbs, the OAuth fetch guards, the MCP settings cards, the settings
  editor's panes, the account menu, the storage browser's selection and
  mutations, and the command menu's row logic move to `*.internal` modules.
  Each public module still exports the names it had.
- `.groot/lib/engine.ts` keeps the sync run and re-exports the rest from
  `apply.ts`, `report.ts`, `synced-files.ts`, `sync-result.ts` and
  `upstream-plan.ts`.
