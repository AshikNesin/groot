import { describe, expect, it } from "vite-plus/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import { db } from "@groot/core/database";
import { todos } from "../../../apps/web/src/server/db/schema";
import { api, createTestApp, signIn } from "../helpers";

const app = createTestApp();

/** The kit's own suites mount the kit in an app of their own, so only this one sees groot's. */
describe("the web app", () => {
  it.each([
    "/api/v1/auth/me",
    "/api/v1/passkey/list",
    "/api/v1/todos",
    "/api/v1/jobs/stats",
    "/api/v1/storage/files",
    "/api/v1/settings",
    "/api/v1/mcp/keys",
    "/.well-known/oauth-authorization-server",
  ])("mounts %s", async (path) => {
    const { token } = await signIn(app, { isAdmin: true });
    expect(
      (await app.request(path, { headers: { authorization: `Bearer ${token}` } })).status,
    ).toBe(200);
  });

  // The code says that the session guard refused, not the route itself. Only the
  // admin check on the job routes answers the same: mounted outside the guard,
  // they refuse an admin too, and "mounts /api/v1/jobs/stats" fails.
  it.each([
    "/api/v1/todos",
    "/api/v1/jobs/stats",
    "/api/v1/storage/files",
    "/api/v1/settings",
    "/api/v1/mcp/keys",
  ])("asks for a session on %s", async (path) => {
    expect(await api(app, path)).toMatchObject({
      status: 401,
      body: { error: { code: "SESSION_INVALID" } },
    });
  });

  it.each([
    "/mcp",
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
    "/.well-known/oauth-authorization-server",
    "/oauth/token",
    "/oauth/register",
    "/oauth/revoke",
  ])("lets an MCP client in a browser call %s", async (path) => {
    const preflight = await app.request(path, {
      method: "OPTIONS",
      headers: { origin: "https://client.example", "access-control-request-method": "POST" },
    });
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("serves the todo tools over MCP", async () => {
    const { token, email } = await signIn(app);
    const created = await api<{ secret: string }>(app, "/api/v1/mcp/keys", {
      method: "POST",
      token,
      json: { name: "Laptop" },
    });
    const client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://localhost:3000/mcp"), {
        fetch: async (url, init) => app.request(url.toString(), init),
        requestInit: { headers: { authorization: `Bearer ${created.body.data!.secret}` } },
      }),
    );
    expect(client.getServerVersion()?.name).toBe("groot");
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual([
      "whoami",
      "list_todos",
      "create_todo",
      "set_todo_completed",
    ]);
    const whoami = await client.callTool({ name: "whoami", arguments: {} });
    expect(whoami.structuredContent).toEqual({ email, via: "api_key" });

    const added = await client.callTool({ name: "create_todo", arguments: { title: "From MCP" } });
    const { id } = added.structuredContent as { id: number };
    const [row] = await db.select().from(todos).where(eq(todos.id, id));
    expect(row?.title).toBe("From MCP");
  });
});
