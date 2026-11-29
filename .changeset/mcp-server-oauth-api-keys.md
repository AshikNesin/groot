---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

feat(core, shell): a remote MCP server out of the box, with OAuth 2.1 and API keys

Every app now serves the Model Context Protocol at `/mcp` over Streamable HTTP
(the 2026-07-28 revision: no sessions, `server/discover`), with 2025-era
clients served statelessly unless `config.mcp.legacyClients` is off. There is
no HTTP+SSE transport. `createMcpRoutes({ server })` in
`@groot/core/mcp/mcp.routes` mounts it; the app registers tools in
`apps/web/src/server/mcp/server.ts` (todo tools and `whoami` ship as examples).

Clients sign in through a built-in OAuth 2.1 authorization server (PKCE S256,
Client ID Metadata Documents, dynamic client registration, RFC 8707
resources, RFC 9207 `iss`, rotating refresh tokens, revocation, RFC 9728 and
RFC 8414 discovery) with a consent page at `/connect`, or with an API key
(`Authorization: Bearer groot_sk_…`). Settings gains an MCP section: the
endpoint URL, API keys, and connected apps. New tables `api_keys`,
`oauth_clients` and `oauth_grants` come with migration `0008`. Workers route
`/mcp`, `/oauth/*` and `/.well-known/*` to the Worker (`run_worker_first`).
