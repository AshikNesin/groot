# MCP server

Every groot app is a remote [Model Context Protocol](https://modelcontextprotocol.io)
server. MCP clients such as Claude, ChatGPT, Cursor and VS Code connect to
`<ORIGIN>/mcp` and call the app's tools as the signed-in user. A client signs
in through the app's built-in OAuth 2.1 server, or sends an API key the user
made in **Settings → MCP**. Both runtimes serve it: Node and Cloudflare Workers.

## What ships

| Piece                     | Where                                                                           |
| ------------------------- | ------------------------------------------------------------------------------- |
| The endpoint, OAuth       | `packages/core/src/mcp/mcp.routes.ts` (`createMcpRoutes`)                       |
| Authorization server      | `packages/core/src/mcp/oauth.service.ts`, `oauth-clients.ts`                    |
| API keys                  | `packages/core/src/mcp/api-keys.service.ts`                                     |
| Signed-in management API  | `packages/core/src/mcp/mcp-account.routes.ts` at `/api/v1/mcp`                  |
| Wire types                | `packages/core/src/mcp/mcp.schema.ts`                                           |
| Tables                    | `api_keys`, `oauth_clients`, `oauth_grants` in `@groot/core` schema             |
| Settings → MCP            | `packages/shell/src/components/McpSettings.tsx`                                 |
| Consent page (`/connect`) | `packages/shell/src/pages/oauth/Consent.tsx`                                    |
| The app's tools           | `apps/web/src/server/mcp/server.ts`, `apps/web/src/server/api/todo/todo.mcp.ts` |

The endpoint uses the official SDK, `@modelcontextprotocol/server` v2. It
speaks the **2026-07-28** revision of Streamable HTTP: no sessions, no
`initialize` handshake, `server/discover`, and the protocol version in each
request's `_meta`. Each request is answered on its own, so any process or
isolate can serve it. 2025-era clients, which open with `initialize`, are
served too, statelessly over the same Streamable HTTP endpoint, until
`config.mcp.legacyClients` is turned off. The old HTTP+SSE transport (with
its separate `/sse` endpoint) is not served at all.

## Adding tools

`createMcpServer(caller)` in `apps/web/src/server/mcp/server.ts` builds the
server for each request. Register a feature's tools there, the way
`registerJobHandlers()` registers its jobs:

```ts
// apps/web/src/server/api/post/post.mcp.ts
export function registerPostTools(server: McpServer, caller: McpCaller): void {
  server.registerTool(
    "list_my_posts",
    {
      description: "List the signed-in user's posts.",
      inputSchema: z.object({ limit: z.number().int().max(100).default(20) }),
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      const posts = await postService.listByUser({ userId: caller.user.userId, limit });
      return { content: [{ type: "text", text: JSON.stringify(posts) }] };
    },
  );
}
```

- A tool calls the same service the HTTP routes call. A thrown `Boom` (such as
  an unknown id's 404) becomes a tool error the model can read.
- `caller.user` is the account (`userId`, `email`, `isAdmin`, read from its
  row on every request). `caller.via` is `"oauth"` or `"api_key"`, and
  `caller.clientId` names the OAuth client or the key.
- Scope data to `caller.user.userId` the way the routes scope it to
  `requireUser(c)`. Check `caller.user.isAdmin` before admin-only work.
- Resources and prompts register the same way (`server.registerResource`,
  `server.registerPrompt`). See the
  [SDK server guide](https://ts.sdk.modelcontextprotocol.io/v2/servers/tools).

`todo.mcp.ts` is the reference: `list_todos`, `create_todo` and
`set_todo_completed`. The server also has `whoami`, which reports the account
and how it signed in.

## Connecting a client

Copy the URL from **Settings → MCP** (`https://app.example.com/mcp`).

- **OAuth clients** (Claude, ChatGPT, VS Code, Cursor, MCP Inspector): add the
  URL as a remote or custom connector. The client discovers the authorization
  server, opens the consent page in a browser, and keeps its own tokens.
- **Header-only clients**: create a key under **Settings → MCP → API keys**
  and send it as `Authorization: Bearer groot_sk_…`. For example:

```json
{
  "mcpServers": {
    "groot": {
      "url": "https://app.example.com/mcp",
      "headers": { "Authorization": "Bearer groot_sk_…" }
    }
  }
}
```

A browser-based client sends an `Origin` header. Add its origin to
`config.mcp.allowedOrigins` (MCP Inspector runs on `http://localhost:6274`),
or its requests get a 403.

## Authentication

Every request to `/mcp` needs `Authorization: Bearer`, holding either an
OAuth access token (`groot_at_…`) or an API key (`groot_sk_…`). A missing,
unknown, expired or revoked credential gets a `401` with the RFC 9728
challenge, which tells a client where to start OAuth:

```
WWW-Authenticate: Bearer resource_metadata="https://app.example.com/.well-known/oauth-protected-resource/mcp", scope="mcp"
```

Only the SHA-256 of a token, key or client secret is stored. Each is 32 random
bytes, so a fast hash is enough. A key's secret is shown once, when it is made.

### The OAuth server

| Endpoint                                                              | Spec                                     |
| --------------------------------------------------------------------- | ---------------------------------------- |
| `GET /.well-known/oauth-protected-resource/mcp` (also without `/mcp`) | RFC 9728 protected-resource metadata     |
| `GET /.well-known/oauth-authorization-server`                         | RFC 8414 authorization-server metadata   |
| `GET /oauth/authorize`                                                | Authorization code, PKCE `S256` required |
| `POST /oauth/token`                                                   | `authorization_code`, `refresh_token`    |
| `POST /oauth/register`                                                | RFC 7591 dynamic client registration     |
| `POST /oauth/revoke`                                                  | RFC 7009 token revocation                |

How the flow goes:

1. The client finds the authorization server (the app's own origin is the
   issuer) and identifies itself in one of two ways:
   - **Client ID Metadata Document**, which MCP 2026-07-28 prefers: its
     `client_id` is an HTTPS URL. The server fetches the document when the
     client asks to be authorized. The document's `client_id` must equal the
     URL, its `token_endpoint_auth_method` must be `none`, and nothing is
     stored. The fetch refuses redirects, internal hosts written as names or
     IP literals, responses over 64 KB, and anything slower than 5 seconds.
   - **Dynamic registration**, which MCP deprecates but most clients still
     use. A client registered as `none` is public. Any other client gets a
     `client_secret` (`client_secret_basic` or `client_secret_post`).
2. `/oauth/authorize` checks the request. Two errors cannot be sent back to
   the client safely: an unknown client, and a `redirect_uri` the client never
   registered. For those it shows an error on `/connect`, never redirecting
   to an unverified URI. Other errors go back to the client's `redirect_uri`.
   A valid request is parked in `kv` for 10 minutes and the browser goes to
   `/connect?request=<id>`.
3. On the consent page, the signed-in user sees the client's name, the
   publisher's domain (for a metadata document) or that the name is
   unverified (for a registered client), the scopes, and the host the
   browser returns to. When every redirect URI is on loopback, it also warns
   that a program on this computer is asking. **Allow** mints a single-use
   code that lives 5 minutes.
4. Every authorization response carries `iss` (RFC 9207) and `state`.
5. `/oauth/token` checks the PKCE verifier and the `redirect_uri`, plus the
   `resource` (RFC 8707) when one is sent. It then issues an access token
   (1 hour) and a refresh token (30 days). Every refresh rotates both in one
   compare-and-set update, so a refresh token works once.
6. The tokens are bound to the resource `<ORIGIN>/mcp`, and `/mcp` refuses a
   token issued for any other resource.

Redirect URIs must be HTTPS, plain HTTP on `localhost`, `127.0.0.1` or
`[::1]`, or a native app's private-use scheme (`cursor://…`). A loopback
redirect may use any port, as RFC 8252 requires. The one scope is `mcp`.

Each approval is a row in `oauth_grants`, listed under **Settings → MCP →
Connected apps**. **Disconnect** deletes the row, and the app's access and
refresh tokens stop working at once. Deleting the account deletes its keys
and grants.

## Configuration

`config.mcp` (see [Config](../reference/config.md#settings)):

| Setting                     | Default | Effect                                                         |
| --------------------------- | ------- | -------------------------------------------------------------- |
| `path`                      | `/mcp`  | The endpoint's path. Its URL on `ORIGIN` is the OAuth resource |
| `legacyClients`             | `true`  | Also serve 2025-era clients; `false` serves 2026-07-28 only    |
| `allowedOrigins`            | `[]`    | Browser origins allowed besides `ORIGIN` and `cors.origins`    |
| `dynamicClientRegistration` | `true`  | Offer `/oauth/register`                                        |
| `clientIdMetadataDocuments` | `true`  | Accept HTTPS-URL client ids                                    |
| `accessTokenTtlSeconds`     | `3600`  |                                                                |
| `refreshTokenTtlSeconds`    | 30 days | Restarts on every refresh                                      |

`config.rateLimits.oauth` (60 requests per 15 minutes per IP) covers the four
`/oauth/*` endpoints. On Workers, bind `OAUTH_RATE_LIMITER` to count across
isolates (see [Deploy (Workers)](../guides/deploy-cloudflare.md)).

**`ORIGIN` must be the public URL.** The issuer, the resource and every URL
in the metadata come from it. A client refuses metadata whose issuer does not
match the URL it fetched.

## Runtimes

- **Node**: `isServerRoute()` in `apps/web/src/server/static-assets.ts` sends
  `/mcp`, `/oauth/*` and `/.well-known/*` to the app rather than to Vite (in
  development) or the SPA fallback (in production).
- **Workers**: `wrangler.jsonc` lists the same paths in `run_worker_first`.
  The SDK's `workerd` build validates tool schemas with `@cfworker/json-schema`,
  since Workers cannot run Ajv's generated code.
- `subscriptions/listen` streams, and the `notify` change events behind them,
  are held in memory, per process on Node and per isolate on Workers.

## Tests

`tests/server/api/mcp.test.ts` runs the SDK's own client against the app
in-process: the 2026-07-28 and 2025 eras, API keys, and the whole OAuth flow
through dynamic registration and through a metadata document (the document
fetch is stubbed). It also covers PKCE, single-use codes, refresh rotation,
redirect-URI and resource checks, revocation and the `Origin` check.
`tests/client/pages/consent.test.tsx` covers the consent page.
