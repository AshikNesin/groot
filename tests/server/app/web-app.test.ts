import { describe, expect, it } from "vite-plus/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { createApp } from "@groot/core/app";
import { db } from "@groot/core/database";
import { listedFeatures } from "@groot/core/feature";
import { openRoutes } from "@groot/core/open-routes";
import { todos } from "../../../apps/web/src/server/db/schema";
import { api, createTestApp, signIn } from "../helpers";

const app = createTestApp();

/** An MCP client of groot's own server, signed in with an API key. */
async function connectMcp() {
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
  return { client, email };
}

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

  // The boot checks each public feature. This reads the table of the whole app,
  // so it also sees a route that was mounted on the app itself.
  it("answers a signed-out caller only on the probes and the open routes of its features", () => {
    const open = listedFeatures()
      .filter(({ access }) => access === "public")
      .flatMap(({ mount }) =>
        mount ? openRoutes(new Hono().route(mount.path, mount.routes)) : [],
      );
    expect(open).toContain("POST /api/v1/auth/login");
    expect(new Set(openRoutes(app))).toEqual(new Set([...openRoutes(createApp()), ...open]));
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
    const { client, email } = await connectMcp();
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

  it("answers a todo tool with null for a date that cannot be read, as the API does", async () => {
    const { client } = await connectMcp();
    const [{ id }] = await db
      .insert(todos)
      .values({ title: "Imported", createdAt: sql`'soon'`, updatedAt: sql`'soon'` })
      .returning({ id: todos.id });
    const imported = { id, title: "Imported", completed: false, completedAt: null };

    const list = await client.callTool({ name: "list_todos", arguments: {} });
    expect(list.structuredContent).toEqual({
      todos: expect.arrayContaining([{ ...imported, createdAt: null, updatedAt: null }]),
    });
    const done = await client.callTool({
      name: "set_todo_completed",
      arguments: { id, completed: true },
    });
    expect(done.structuredContent).toMatchObject({ id, completed: true, createdAt: null });
  });
});
