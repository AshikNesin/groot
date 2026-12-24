import { z } from "zod";
import { defineContract, empty, json } from "../contract";

/**
 * The MCP account API's contract and wire types: a web-neutral leaf the shell
 * imports for the settings section and the consent page. Dates are ISO strings.
 */

/** The SPA page an MCP client's authorization request lands on (`/connect?request=…`). */
export const CONSENT_PATH = "/connect";

/** The one scope: use the MCP server's tools as the signed-in user. */
export const MCP_SCOPE = "mcp";

/** What each scope lets a client do, as the consent page words it. */
export const SCOPE_DESCRIPTIONS: Record<string, string> = {
  [MCP_SCOPE]: "Use this app's MCP tools, resources and prompts as you",
};

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long"),
  /** Days until the key stops working; omitted or null for a key that does not expire. */
  expiresInDays: z.number().int().positive().max(3650).nullish(),
});

export const authorizationDecisionSchema = z.object({ approve: z.boolean() });

export type CreateApiKeyInput = z.input<typeof createApiKeySchema>;
export type AuthorizationDecisionInput = z.input<typeof authorizationDecisionSchema>;

/** An API key as its owner sees it: never the key itself, only its prefix. */
const apiKeySchema = z.object({
  id: z.number(),
  name: z.string(),
  /** The key's first characters, e.g. `groot_sk_Ab3x`. */
  prefix: z.string(),
  lastUsedAt: z.string().nullable(),
  /** Null for a key that does not expire. */
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});

export type ApiKey = z.infer<typeof apiKeySchema>;

/** `POST /mcp/keys`: the new key, and its secret, shown this once. */
const createdApiKeySchema = z.object({ apiKey: apiKeySchema, secret: z.string() });

export type CreatedApiKey = z.infer<typeof createdApiKeySchema>;

/** An app the user connected through OAuth. */
const mcpConnectionSchema = z.object({
  id: z.number(),
  clientId: z.string(),
  clientName: z.string(),
  scopes: z.array(z.string()),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
});

export type McpConnection = z.infer<typeof mcpConnectionSchema>;

/** `GET /mcp/server`: where clients connect. */
const mcpServerInfoSchema = z.object({
  /** The MCP endpoint, e.g. `https://app.example.com/mcp`. */
  url: z.string(),
  /** The OAuth issuer (this app's origin). */
  issuer: z.string(),
});

export type McpServerInfo = z.infer<typeof mcpServerInfoSchema>;

/** A pending authorization request, as the consent page shows it. */
const authorizationRequestSchema = z.object({
  id: z.string(),
  client: z.object({
    id: z.string(),
    name: z.string(),
    uri: z.string().nullable(),
    logoUri: z.string().nullable(),
    /**
     * `metadata-document`: the client is identified by an HTTPS URL its
     * publisher controls (`host` is that URL's host). `registered`: it
     * registered itself and its name is unverified.
     */
    kind: z.enum(["metadata-document", "registered"]),
    host: z.string().nullable(),
  }),
  /** Where the browser goes after the decision. */
  redirectUri: z.string(),
  redirectHost: z.string(),
  /** True when every redirect is to this machine (`localhost`, `127.0.0.1`). */
  redirectIsLoopback: z.boolean(),
  scopes: z.array(z.object({ name: z.string(), description: z.string() })),
});

export type AuthorizationRequestView = z.infer<typeof authorizationRequestSchema>;

/** `POST /mcp/authorizations/:id`: where to send the browser. */
const authorizationDecisionResultSchema = z.object({ redirectTo: z.string() });

export type AuthorizationDecisionResult = z.infer<typeof authorizationDecisionResultSchema>;

/**
 * The signed-in user's side of MCP: the endpoint's URL, API keys, connected
 * apps, and the answer to a pending OAuth authorization request (the consent
 * page). `mcp-account.routes.ts` answers it and `@groot/shell/services/mcp`
 * calls it.
 */
export const mcpAccountContract = defineContract("/mcp", {
  server: { route: "GET /server", returns: json(mcpServerInfoSchema) },
  listKeys: { route: "GET /keys", returns: json(z.array(apiKeySchema)) },
  createKey: {
    route: "POST /keys",
    body: createApiKeySchema,
    returns: json(createdApiKeySchema, 201),
  },
  deleteKey: { route: "DELETE /keys/:id", returns: empty },
  listConnections: { route: "GET /connections", returns: json(z.array(mcpConnectionSchema)) },
  deleteConnection: { route: "DELETE /connections/:id", returns: empty },
  authorization: { route: "GET /authorizations/:id", returns: json(authorizationRequestSchema) },
  decide: {
    route: "POST /authorizations/:id",
    body: authorizationDecisionSchema,
    returns: json(authorizationDecisionResultSchema),
  },
});
