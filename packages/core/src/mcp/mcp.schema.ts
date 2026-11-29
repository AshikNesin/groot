import { z } from "zod";

/**
 * MCP wire types and request schemas: a web-neutral leaf the shell imports
 * for the settings section and the consent page. Dates are ISO strings.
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
export interface ApiKey {
  id: number;
  name: string;
  /** The key's first characters, e.g. `groot_sk_Ab3x`. */
  prefix: string;
  lastUsedAt: string | null;
  /** Null for a key that does not expire. */
  expiresAt: string | null;
  createdAt: string;
}

/** `POST /mcp/keys`: the new key, and its secret, shown this once. */
export interface CreatedApiKey {
  apiKey: ApiKey;
  secret: string;
}

/** An app the user connected through OAuth. */
export interface McpConnection {
  id: number;
  clientId: string;
  clientName: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

/** `GET /mcp/server`: where clients connect. */
export interface McpServerInfo {
  /** The MCP endpoint, e.g. `https://app.example.com/mcp`. */
  url: string;
  /** The OAuth issuer (this app's origin). */
  issuer: string;
}

/** A pending authorization request, as the consent page shows it. */
export interface AuthorizationRequestView {
  id: string;
  client: {
    id: string;
    name: string;
    uri: string | null;
    logoUri: string | null;
    /**
     * `metadata-document`: the client is identified by an HTTPS URL its
     * publisher controls (`host` is that URL's host). `registered`: it
     * registered itself and its name is unverified.
     */
    kind: "metadata-document" | "registered";
    host: string | null;
  };
  /** Where the browser goes after the decision. */
  redirectUri: string;
  redirectHost: string;
  /** True when every redirect is to this machine (`localhost`, `127.0.0.1`). */
  redirectIsLoopback: boolean;
  scopes: Array<{ name: string; description: string }>;
}

/** `POST /mcp/authorizations/:id`: where to send the browser. */
export interface AuthorizationDecisionResult {
  redirectTo: string;
}
