import { eq } from "drizzle-orm";
import { z } from "zod";
import { config } from "../config";
import { db, oauthClients } from "../database";
import { logger } from "../logger";
import { hashToken, randomId, randomToken, TOKEN_PREFIX } from "./tokens";

/**
 * Who an OAuth request comes from. A client is either one that registered
 * itself (RFC 7591, a row in `oauth_clients`) or one whose `client_id` is the
 * HTTPS URL of its Client ID Metadata Document, which is fetched on demand
 * and never stored (MCP 2026-07-28 prefers it to registration).
 */

export type TokenEndpointAuthMethod = "none" | "client_secret_basic" | "client_secret_post";

export interface ResolvedClient {
  id: string;
  name: string;
  redirectUris: string[];
  authMethod: TokenEndpointAuthMethod;
  /** SHA-256 of the secret of a confidential registered client. */
  secretHash: string | null;
  clientUri: string | null;
  logoUri: string | null;
  kind: "metadata-document" | "registered";
}

/** An OAuth error response (`{ error, error_description }`). */
export class OAuthFailure extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status: 400 | 401 | 403 = 400,
  ) {
    super(description);
    this.name = "OAuthFailure";
  }
}

const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname);
}

/**
 * Why a redirect URI cannot be registered, or `undefined` when it can: an
 * absolute URI with no fragment that is HTTPS, HTTP on a loopback host, or a
 * native app's private-use scheme (RFC 8252, `cursor://…`).
 */
export function redirectUriProblem(value: string): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return `${value} is not an absolute URI`;
  }
  if (url.hash) return `${value} has a fragment`;
  if (BLOCKED_SCHEMES.has(url.protocol)) return `${value} uses a forbidden scheme`;
  if (url.protocol === "http:" && !isLoopbackHost(url.hostname)) {
    return `${value} must use HTTPS (plain HTTP is allowed only for localhost)`;
  }
  return undefined;
}

/**
 * Whether `requested` is one of `registered`: an exact match, except that a
 * loopback redirect may use any port (RFC 8252 §7.3), since a native app
 * picks a free one each run.
 */
export function redirectUriMatches(registered: string[], requested: string): boolean {
  if (registered.includes(requested)) return true;
  let want: URL;
  try {
    want = new URL(requested);
  } catch {
    return false;
  }
  if (want.protocol !== "http:" || !isLoopbackHost(want.hostname)) return false;
  return registered.some((entry) => {
    try {
      const have = new URL(entry);
      return (
        have.protocol === "http:" &&
        have.hostname === want.hostname &&
        have.pathname === want.pathname &&
        have.search === want.search
      );
    } catch {
      return false;
    }
  });
}

function optionalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

// ── Dynamic client registration (RFC 7591) ────────────────────────────────

export const clientRegistrationSchema = z.object({
  redirect_uris: z.array(z.string()).min(1, "redirect_uris is required"),
  client_name: z.string().trim().min(1).max(200).optional(),
  client_uri: z.string().optional(),
  logo_uri: z.string().optional(),
  token_endpoint_auth_method: z
    .enum(["none", "client_secret_basic", "client_secret_post"])
    .optional()
    .default("client_secret_basic"),
  grant_types: z.array(z.string()).optional().default(["authorization_code"]),
  response_types: z.array(z.string()).optional().default(["code"]),
  scope: z.string().optional(),
  application_type: z.enum(["web", "native"]).optional(),
  software_id: z.string().optional(),
  software_version: z.string().optional(),
});

/** RFC 7591 §3.2.1: the registered client, with its secret when it is confidential. */
export async function registerClient(body: unknown): Promise<Record<string, unknown>> {
  const parsed = clientRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new OAuthFailure(
      "invalid_client_metadata",
      issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid client metadata",
    );
  }
  const metadata = parsed.data;
  for (const uri of metadata.redirect_uris) {
    const problem = redirectUriProblem(uri);
    if (problem) throw new OAuthFailure("invalid_redirect_uri", problem);
  }
  const unsupportedGrant = metadata.grant_types.find(
    (grant) => grant !== "authorization_code" && grant !== "refresh_token",
  );
  if (unsupportedGrant) {
    throw new OAuthFailure(
      "invalid_client_metadata",
      `grant_type ${unsupportedGrant} is not supported`,
    );
  }
  if (metadata.response_types.some((type) => type !== "code")) {
    throw new OAuthFailure("invalid_client_metadata", "Only the code response type is supported");
  }

  const id = randomId();
  const secret =
    metadata.token_endpoint_auth_method === "none" ? null : randomToken(TOKEN_PREFIX.clientSecret);
  const name = metadata.client_name ?? "Unnamed MCP client";
  const [row] = await db
    .insert(oauthClients)
    .values({
      id,
      name,
      redirectUris: metadata.redirect_uris,
      tokenEndpointAuthMethod: metadata.token_endpoint_auth_method,
      secretHash: secret ? await hashToken(secret) : null,
      clientUri: optionalUrl(metadata.client_uri),
      logoUri: optionalUrl(metadata.logo_uri),
    })
    .returning();

  return {
    client_id: id,
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_id_issued_at: Math.floor(row!.createdAt.getTime() / 1000),
    client_name: name,
    redirect_uris: metadata.redirect_uris,
    token_endpoint_auth_method: metadata.token_endpoint_auth_method,
    grant_types: metadata.grant_types,
    response_types: metadata.response_types,
    ...(row!.clientUri ? { client_uri: row!.clientUri } : {}),
    ...(row!.logoUri ? { logo_uri: row!.logoUri } : {}),
    ...(metadata.scope ? { scope: metadata.scope } : {}),
    ...(metadata.application_type ? { application_type: metadata.application_type } : {}),
  };
}

// ── Client ID Metadata Documents ──────────────────────────────────────────

const METADATA_DOCUMENT_MAX_BYTES = 64 * 1024;
const METADATA_DOCUMENT_TIMEOUT_MS = 5_000;

const metadataDocumentSchema = z.object({
  client_id: z.string(),
  client_name: z.string().trim().min(1).max(200),
  redirect_uris: z.array(z.string()).min(1),
  client_uri: z.string().optional(),
  logo_uri: z.string().optional(),
  token_endpoint_auth_method: z.string().optional(),
});

/** True for a `client_id` that names a metadata document: an HTTPS URL with a path. */
export function isMetadataDocumentClientId(clientId: string): boolean {
  try {
    const url = new URL(clientId);
    return url.protocol === "https:" && url.pathname !== "/" && url.pathname !== "";
  } catch {
    return false;
  }
}

/**
 * A host this server must not fetch from: loopback, private and link-local
 * addresses, written as a name or a literal. Names that resolve to such an
 * address cannot be caught without DNS, which Workers do not expose; the
 * fetch also refuses redirects, so a public host cannot bounce it inward.
 */
function isInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host.startsWith("[")) return true; // IPv6 literal
  const octets = host.split(".");
  if (octets.length === 4 && octets.every((part) => /^\d{1,3}$/.test(part))) {
    const [a, b] = octets.map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  return false;
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > METADATA_DOCUMENT_MAX_BYTES) {
      await reader.cancel();
      throw new Error("document is larger than 64 KB");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function fetchMetadataDocument(clientId: string): Promise<ResolvedClient> {
  const url = new URL(clientId);
  if (isInternalHost(url.hostname)) {
    throw new OAuthFailure("invalid_client", "The client metadata document is on an internal host");
  }
  let document: unknown;
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(METADATA_DOCUMENT_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    document = JSON.parse(await readCapped(response));
  } catch (error) {
    logger.warn({ clientId, err: error }, "Client metadata document fetch failed");
    throw new OAuthFailure("invalid_client", "The client metadata document could not be fetched");
  }

  const parsed = metadataDocumentSchema.safeParse(document);
  if (!parsed.success) {
    throw new OAuthFailure("invalid_client", "The client metadata document is not valid");
  }
  const metadata = parsed.data;
  if (metadata.client_id !== clientId) {
    throw new OAuthFailure(
      "invalid_client",
      "The client metadata document names another client_id",
    );
  }
  if (metadata.token_endpoint_auth_method && metadata.token_endpoint_auth_method !== "none") {
    throw new OAuthFailure(
      "invalid_client",
      `token_endpoint_auth_method ${metadata.token_endpoint_auth_method} is not supported for metadata-document clients`,
    );
  }
  for (const uri of metadata.redirect_uris) {
    const problem = redirectUriProblem(uri);
    if (problem) throw new OAuthFailure("invalid_client", problem);
  }
  return {
    id: clientId,
    name: metadata.client_name,
    redirectUris: metadata.redirect_uris,
    authMethod: "none",
    secretHash: null,
    clientUri: optionalUrl(metadata.client_uri),
    logoUri: optionalUrl(metadata.logo_uri),
    kind: "metadata-document",
  };
}

/** The client a `client_id` names; `invalid_client` when there is none. */
export async function resolveClient(clientId: string): Promise<ResolvedClient> {
  if (isMetadataDocumentClientId(clientId)) {
    if (!config.mcp.clientIdMetadataDocuments) {
      throw new OAuthFailure("invalid_client", "Client ID metadata documents are not accepted");
    }
    return fetchMetadataDocument(clientId);
  }
  const [row] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1);
  if (!row) throw new OAuthFailure("invalid_client", "Unknown client_id", 401);
  return {
    id: row.id,
    name: row.name,
    redirectUris: row.redirectUris,
    authMethod: row.tokenEndpointAuthMethod,
    secretHash: row.secretHash,
    clientUri: row.clientUri,
    logoUri: row.logoUri,
    kind: "registered",
  };
}

/**
 * The token endpoint's client authentication: the `client_id` (from the form
 * or HTTP Basic), and its secret when the client is confidential.
 */
export async function authenticateClient(
  form: Record<string, string | undefined>,
  authorization: string | undefined,
): Promise<string> {
  let clientId = form.client_id;
  let secret = form.client_secret;
  let via: TokenEndpointAuthMethod = secret ? "client_secret_post" : "none";
  if (authorization?.toLowerCase().startsWith("basic ")) {
    try {
      const decoded = atob(authorization.slice(6).trim());
      const colon = decoded.indexOf(":");
      if (colon < 0) throw new Error("no colon");
      clientId = decodeURIComponent(decoded.slice(0, colon));
      secret = decodeURIComponent(decoded.slice(colon + 1));
      via = "client_secret_basic";
    } catch {
      throw new OAuthFailure("invalid_client", "Malformed Basic credentials", 401);
    }
  }
  if (!clientId) throw new OAuthFailure("invalid_client", "client_id is required", 401);
  // A metadata-document client is public: nothing to check beyond its id,
  // which the code or refresh token it presents is bound to.
  if (isMetadataDocumentClientId(clientId)) return clientId;

  const [row] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1);
  if (!row) throw new OAuthFailure("invalid_client", "Unknown client_id", 401);
  if (row.tokenEndpointAuthMethod === "none") return clientId;
  if (!secret || !row.secretHash || (await hashToken(secret)) !== row.secretHash) {
    throw new OAuthFailure("invalid_client", "Client authentication failed", 401);
  }
  if (via === "none") throw new OAuthFailure("invalid_client", "Client authentication failed", 401);
  return clientId;
}
