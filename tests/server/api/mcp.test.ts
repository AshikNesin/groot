import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { OAuthClientProvider } from "@modelcontextprotocol/client";
import { db } from "@groot/core/database";
import { todos } from "../../../apps/web/src/server/db/schema";
import { api, createTestApp, setAppConfig, signIn, type TestApp } from "../helpers";

const ORIGIN = "http://localhost:3000";
const MCP_URL = `${ORIGIN}/mcp`;
const REDIRECT_URI = "http://127.0.0.1:33418/callback";

const app = createTestApp();

/** The app as the client's `fetch`: every request goes to it in-process. */
function appFetch(target: TestApp = app) {
  return async (url: string | URL, init?: RequestInit) => target.request(url.toString(), init);
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAppConfig();
});

/** The SDK client, speaking 2026-07-28 (`server/discover`, no session) unless told `legacy`. */
async function connect(
  transport: StreamableHTTPClientTransport,
  era: "modern" | "legacy" = "modern",
) {
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    { versionNegotiation: { mode: era === "modern" ? { pin: "2026-07-28" } : "legacy" } },
  );
  await client.connect(transport);
  return client;
}

function bearerTransport(token: string) {
  return new StreamableHTTPClientTransport(new URL(MCP_URL), {
    fetch: appFetch(),
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
}

/**
 * An in-memory `OAuthClientProvider`, as a desktop client keeps one: the SDK
 * client discovers the server, registers (or presents a metadata document
 * URL) and exchanges the code; `redirectToAuthorization` records the URL a
 * browser would open.
 */
function memoryProvider(options: { clientMetadataUrl?: string } = {}) {
  const state: {
    client?: Awaited<ReturnType<OAuthClientProvider["clientInformation"]>>;
    tokens?: Awaited<ReturnType<OAuthClientProvider["tokens"]>>;
    verifier?: string;
    authorizationUrl?: URL;
  } = {};
  const provider: OAuthClientProvider = {
    get redirectUrl() {
      return REDIRECT_URI;
    },
    clientMetadataUrl: options.clientMetadataUrl,
    get clientMetadata() {
      return {
        client_name: "Test Desktop",
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
      };
    },
    state: () => "state-123",
    clientInformation: () => state.client,
    saveClientInformation: (info) => {
      state.client = info;
    },
    tokens: () => state.tokens,
    saveTokens: (tokens) => {
      state.tokens = tokens;
    },
    redirectToAuthorization: (url) => {
      state.authorizationUrl = url;
    },
    saveCodeVerifier: (verifier) => {
      state.verifier = verifier;
    },
    codeVerifier: () => state.verifier ?? "",
  };
  return { provider, state };
}

/** What the browser does: open the authorization URL, land on the consent page, answer it. */
async function consent(authorizationUrl: URL, token: string, approve = true) {
  const authorize = await app.request(authorizationUrl.toString());
  expect(authorize.status).toBe(302);
  const consentPage = new URL(authorize.headers.get("location")!, ORIGIN);
  expect(consentPage.pathname).toBe("/connect");
  const requestId = consentPage.searchParams.get("request")!;
  const decision = await api<{ redirectTo: string }>(
    app,
    `/api/v1/mcp/authorizations/${requestId}`,
    {
      method: "POST",
      token,
      json: { approve },
    },
  );
  expect(decision.status).toBe(200);
  return new URL(decision.body.data!.redirectTo);
}

/** Run the SDK client's whole OAuth flow and return the connected client and its tokens. */
async function connectWithOAuth(token: string, options: { clientMetadataUrl?: string } = {}) {
  const { provider, state } = memoryProvider(options);
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    fetch: appFetch(),
    authProvider: provider,
  });
  await expect(connect(transport)).rejects.toThrow();
  expect(state.authorizationUrl).toBeDefined();

  const callback = await consent(state.authorizationUrl!, token);
  expect(callback.searchParams.get("state")).toBe("state-123");
  expect(callback.searchParams.get("iss")).toBe(ORIGIN);
  await transport.finishAuth(callback.searchParams);

  const client = await connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      fetch: appFetch(),
      authProvider: provider,
    }),
  );
  return { client, state };
}

function pkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

async function registerPublicClient(redirectUris = [REDIRECT_URI]) {
  const response = await app.request("/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Hand Client",
      redirect_uris: redirectUris,
      token_endpoint_auth_method: "none",
    }),
  });
  expect(response.status).toBe(201);
  return (await response.json()) as { client_id: string };
}

/** The authorization code flow by hand, for the cases the SDK client never sends. */
async function handAuthorize(token: string, params: Record<string, string>) {
  const url = new URL("/oauth/authorize", ORIGIN);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await app.request(url.toString());
  expect(response.status).toBe(302);
  const location = new URL(response.headers.get("location")!, ORIGIN);
  if (location.pathname !== "/connect" || !location.searchParams.get("request")) return location;
  return consent(url, token);
}

function tokenRequest(form: Record<string, string>) {
  return app.request("/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
}

async function codeGrant(token: string) {
  const { client_id } = await registerPublicClient();
  const { verifier, challenge } = pkcePair();
  const callback = await handAuthorize(token, {
    response_type: "code",
    client_id,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: MCP_URL,
  });
  const code = callback.searchParams.get("code")!;
  return { client_id, verifier, code };
}

describe("MCP discovery", () => {
  it("answers an unauthenticated request with a 401 that names the resource metadata", async () => {
    const response = await app.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp", scope="mcp"`,
    );
  });

  it("serves protected-resource and authorization-server metadata", async () => {
    const resource = await (await app.request("/.well-known/oauth-protected-resource/mcp")).json();
    expect(resource).toMatchObject({ resource: MCP_URL, authorization_servers: [ORIGIN] });

    const server = await (await app.request("/.well-known/oauth-authorization-server")).json();
    expect(server).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    });
  });
});

describe("MCP over an API key", () => {
  it("lists and calls tools as the key's owner, and stops once the key is deleted", async () => {
    const { token } = await signIn(app);
    const created = await api<{ apiKey: { id: number; prefix: string }; secret: string }>(
      app,
      "/api/v1/mcp/keys",
      { method: "POST", token, json: { name: "Laptop" } },
    );
    expect(created.status).toBe(201);
    expect(created.body.data!.secret.startsWith(created.body.data!.apiKey.prefix)).toBe(true);

    const client = await connect(bearerTransport(created.body.data!.secret));
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["list_todos", "create_todo", "set_todo_completed"]),
    );

    const result = await client.callTool({ name: "create_todo", arguments: { title: "From MCP" } });
    const id = (result.structuredContent as { id: number }).id;
    const [row] = await db.select().from(todos).where(eq(todos.id, id));
    expect(row?.title).toBe("From MCP");

    const listed = await api<Array<{ lastUsedAt: string | null }>>(app, "/api/v1/mcp/keys", {
      token,
    });
    expect(listed.body.data![0]!.lastUsedAt).not.toBeNull();

    await api(app, `/api/v1/mcp/keys/${created.body.data!.apiKey.id}`, { method: "DELETE", token });
    await expect(connect(bearerTransport(created.body.data!.secret))).rejects.toThrow();
  });

  it("refuses an expired key", async () => {
    const { token } = await signIn(app);
    const created = await api<{ secret: string }>(app, "/api/v1/mcp/keys", {
      method: "POST",
      token,
      json: { name: "Short", expiresInDays: 1 },
    });
    vi.setSystemTime(Date.now() + 2 * 86_400_000);
    const response = await app.request("/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${created.body.data!.secret}` },
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("does not show one user's keys to another", async () => {
    const owner = await signIn(app);
    const other = await signIn(app);
    const created = await api<{ apiKey: { id: number } }>(app, "/api/v1/mcp/keys", {
      method: "POST",
      token: owner.token,
      json: { name: "Mine" },
    });
    const listed = await api<unknown[]>(app, "/api/v1/mcp/keys", { token: other.token });
    expect(listed.body.data).toEqual([]);
    const deleted = await api(app, `/api/v1/mcp/keys/${created.body.data!.apiKey.id}`, {
      method: "DELETE",
      token: other.token,
    });
    expect(deleted.status).toBe(404);
  });
});

describe("MCP over OAuth", () => {
  it("connects the SDK client through dynamic registration, consent and PKCE", async () => {
    const { token, email } = await signIn(app);
    const { client } = await connectWithOAuth(token);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toContain("list_todos");
    const whoami = await client.callTool({ name: "whoami", arguments: {} });
    expect(whoami.structuredContent).toEqual({ email, via: "oauth" });

    const connections = await api<Array<{ clientName: string; scopes: string[] }>>(
      app,
      "/api/v1/mcp/connections",
      { token },
    );
    expect(connections.body.data).toMatchObject([{ clientName: "Test Desktop", scopes: ["mcp"] }]);
  });

  it("connects a client identified by a Client ID Metadata Document", async () => {
    const documentUrl = "https://client.example.com/oauth/client.json";
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input instanceof Request ? input.url : input) !== documentUrl) {
        return realFetch(input, init);
      }
      return Response.json({
        client_id: documentUrl,
        client_name: "Metadata Client",
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: "none",
      });
    });
    const { token } = await signIn(app);
    const { client, state } = await connectWithOAuth(token, { clientMetadataUrl: documentUrl });
    expect(state.client?.client_id).toBe(documentUrl);
    expect((await client.listTools()).tools.length).toBeGreaterThan(0);

    const connections = await api<Array<{ clientId: string; clientName: string }>>(
      app,
      "/api/v1/mcp/connections",
      { token },
    );
    expect(connections.body.data).toMatchObject([
      { clientId: documentUrl, clientName: "Metadata Client" },
    ]);
  });

  it("rotates the refresh token and refuses the old one", async () => {
    const { token } = await signIn(app);
    const { client_id, verifier, code } = await codeGrant(token);
    const first = await tokenRequest({
      grant_type: "authorization_code",
      client_id,
      code,
      code_verifier: verifier,
      redirect_uri: REDIRECT_URI,
      resource: MCP_URL,
    });
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    const issued = (await first.json()) as { access_token: string; refresh_token: string };

    const refreshed = await tokenRequest({
      grant_type: "refresh_token",
      client_id,
      refresh_token: issued.refresh_token,
    });
    expect(refreshed.status).toBe(200);
    const next = (await refreshed.json()) as { access_token: string; refresh_token: string };
    expect(next.refresh_token).not.toBe(issued.refresh_token);

    const replay = await tokenRequest({
      grant_type: "refresh_token",
      client_id,
      refresh_token: issued.refresh_token,
    });
    expect(replay.status).toBe(400);
    expect(await replay.json()).toMatchObject({ error: "invalid_grant" });

    const oldAccess = await app.request("/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${issued.access_token}` },
    });
    expect(oldAccess.status).toBe(401);
    expect((await connect(bearerTransport(next.access_token))).getServerVersion()?.name).toBe(
      "groot",
    );
  });

  it("uses each code once and checks the PKCE verifier", async () => {
    const { token } = await signIn(app);
    const { client_id, verifier, code } = await codeGrant(token);
    const wrongVerifier = await tokenRequest({
      grant_type: "authorization_code",
      client_id,
      code,
      code_verifier: `${verifier}x`,
    });
    expect(await wrongVerifier.json()).toMatchObject({ error: "invalid_grant" });
    // The failed attempt consumed the code: the right verifier is too late.
    const retry = await tokenRequest({
      grant_type: "authorization_code",
      client_id,
      code,
      code_verifier: verifier,
    });
    expect(await retry.json()).toMatchObject({ error: "invalid_grant" });
  });

  it("never redirects to a redirect_uri the client did not register", async () => {
    const { token } = await signIn(app);
    const { client_id } = await registerPublicClient();
    const location = await handAuthorize(token, {
      response_type: "code",
      client_id,
      redirect_uri: "https://attacker.example/callback",
      code_challenge: pkcePair().challenge,
      code_challenge_method: "S256",
    });
    expect(location.origin).toBe(ORIGIN);
    expect(location.pathname).toBe("/connect");
    expect(location.searchParams.get("error")).toBe("invalid_request");
  });

  it("sends errors that are safe to redirect back to the client, with iss and state", async () => {
    const { token } = await signIn(app);
    const { client_id } = await registerPublicClient();
    const noPkce = await handAuthorize(token, {
      response_type: "code",
      client_id,
      redirect_uri: REDIRECT_URI,
      state: "s1",
    });
    expect(noPkce.origin + noPkce.pathname).toBe(REDIRECT_URI);
    expect(Object.fromEntries(noPkce.searchParams)).toMatchObject({
      error: "invalid_request",
      state: "s1",
      iss: ORIGIN,
    });

    const otherResource = await handAuthorize(token, {
      response_type: "code",
      client_id,
      redirect_uri: REDIRECT_URI,
      code_challenge: pkcePair().challenge,
      code_challenge_method: "S256",
      resource: "https://other.example/mcp",
    });
    expect(otherResource.searchParams.get("error")).toBe("invalid_target");
  });

  it("returns access_denied when the user declines", async () => {
    const { token } = await signIn(app);
    const { client_id } = await registerPublicClient();
    const url = new URL("/oauth/authorize", ORIGIN);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id,
      redirect_uri: REDIRECT_URI,
      code_challenge: pkcePair().challenge,
      code_challenge_method: "S256",
      state: "s2",
    }).toString();
    const callback = await consent(url, token, false);
    expect(Object.fromEntries(callback.searchParams)).toMatchObject({
      error: "access_denied",
      state: "s2",
      iss: ORIGIN,
    });
  });

  it("ends an app's access when its connection is removed", async () => {
    const { token } = await signIn(app);
    const { client_id, verifier, code } = await codeGrant(token);
    const issued = (await (
      await tokenRequest({
        grant_type: "authorization_code",
        client_id,
        code,
        code_verifier: verifier,
      })
    ).json()) as { access_token: string };
    const connections = await api<Array<{ id: number }>>(app, "/api/v1/mcp/connections", { token });
    await api(app, `/api/v1/mcp/connections/${connections.body.data![0]!.id}`, {
      method: "DELETE",
      token,
    });
    const response = await app.request("/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${issued.access_token}` },
    });
    expect(response.status).toBe(401);
  });

  it("refuses a redirect URI that is neither HTTPS nor loopback at registration", async () => {
    const response = await app.request("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["http://example.com/callback"] }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_redirect_uri" });
  });

  it("issues a secret to a confidential client and requires it at the token endpoint", async () => {
    const { token } = await signIn(app);
    const registered = (await (
      await app.request("/oauth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Web App", redirect_uris: [REDIRECT_URI] }),
      })
    ).json()) as { client_id: string; client_secret: string; token_endpoint_auth_method: string };
    expect(registered.token_endpoint_auth_method).toBe("client_secret_basic");

    const { verifier, challenge } = pkcePair();
    const callback = await handAuthorize(token, {
      response_type: "code",
      client_id: registered.client_id,
      redirect_uri: REDIRECT_URI,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    const form = { grant_type: "authorization_code", code: callback.searchParams.get("code")! };
    const withoutSecret = await tokenRequest({
      ...form,
      client_id: registered.client_id,
      code_verifier: verifier,
    });
    expect(withoutSecret.status).toBe(401);

    const basic = btoa(`${registered.client_id}:${registered.client_secret}`);
    const authorizeAgain = await handAuthorize(token, {
      response_type: "code",
      client_id: registered.client_id,
      redirect_uri: REDIRECT_URI,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    const withSecret = await app.request("/oauth/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${basic}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authorizeAgain.searchParams.get("code")!,
        code_verifier: verifier,
      }).toString(),
    });
    expect(withSecret.status).toBe(200);
  });
});

describe("MCP protocol eras", () => {
  async function apiKey() {
    const { token } = await signIn(app);
    const created = await api<{ secret: string }>(app, "/api/v1/mcp/keys", {
      method: "POST",
      token,
      json: { name: "Era" },
    });
    return created.body.data!.secret;
  }

  it("serves a 2025-era client that opens with initialize", async () => {
    const client = await connect(bearerTransport(await apiKey()), "legacy");
    expect(client.getNegotiatedProtocolVersion()).toBe("2025-11-25");
    expect((await client.listTools()).tools.map((tool) => tool.name)).toContain("list_todos");
  });

  it("refuses 2025-era traffic when mcp.legacyClients is off", async () => {
    const secret = await apiKey();
    setAppConfig({ mcp: { legacyClients: false } });
    const strict = createTestApp();
    const transport = (target: TestApp) =>
      new StreamableHTTPClientTransport(new URL(MCP_URL), {
        fetch: appFetch(target),
        requestInit: { headers: { authorization: `Bearer ${secret}` } },
      });
    await expect(connect(transport(strict), "legacy")).rejects.toThrow();
    const modern = await connect(transport(strict));
    expect(modern.getNegotiatedProtocolVersion()).toBe("2026-07-28");
  });
});

describe("MCP endpoint origin check", () => {
  it("refuses a browser request from an origin it does not know", async () => {
    const response = await app.request("/mcp", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(403);
  });

  it("accepts an origin listed in mcp.allowedOrigins", async () => {
    setAppConfig({ mcp: { allowedOrigins: ["http://localhost:6274"] } });
    const response = await app.request("/mcp", {
      method: "POST",
      headers: { origin: "http://localhost:6274" },
    });
    expect(response.status).toBe(401);
  });
});
