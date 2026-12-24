---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

The settings API and the MCP account API (`/api/v1/settings`, `/api/v1/mcp`)
each have one contract, `appSettingsContract` and `mcpAccountContract`, which
the server answers and the shell calls. The requests, the answers and the
routers' exports are the same as before, so nothing has to change.

- `mcpAccountApi` (`@groot/shell/services/mcp`) calls the MCP account API, and
  `mcpService` is deprecated. Replace `mcpService.deleteKey(id)` with
  `mcpAccountApi.deleteKey({ params: { id } })`, `mcpService.createKey(input)`
  with `mcpAccountApi.createKey({ body: input })`, and
  `mcpService.decide(id, approve)` with
  `mcpAccountApi.decide({ params: { id }, body: { approve } })`.
- The server parses each answer with its schema. A row that your code wrote to
  the `APP_SETTING` kv namespace itself, in a shape that is not `AppSetting`, is
  now a `500`. Write settings through `@groot/core/settings/app-settings.service`.
