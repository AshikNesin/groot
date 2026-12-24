import { Hono } from "hono";
import { z } from "zod";
import { describe, expect, it } from "vite-plus/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import { createApp } from "@groot/core/app";
import { createUser } from "@groot/core/auth/auth.service";
import { defineFeature, defineTools, type Access, type Feature } from "@groot/core/feature";
import { createApiKey } from "@groot/core/mcp/api-keys.service";
import { mcpFeature } from "@groot/core/mcp/mcp.feature";
import { resourceUrl } from "@groot/core/mcp/tokens";
import { issueSession } from "@groot/core/session/token";
import type { AppEnv } from "@groot/core/types";

const router = () => new Hono<AppEnv>().get("/", (c) => c.text("answered"));

const member = await createUser({ email: "member@example.com", password: "correct horse battery" });
const admin = await createUser(
  { email: "admin@example.com", password: "correct horse battery" },
  { isAdmin: true },
);
const tokens = {
  anonymous: undefined,
  member: (await issueSession(member)).token,
  admin: (await issueSession(admin)).token,
};

/** What `path` answers each caller. */
async function statuses(app: Hono<AppEnv>, path: string) {
  const ask = async (token?: string) =>
    (await app.request(path, { headers: token ? { authorization: `Bearer ${token}` } : {} }))
      .status;
  return {
    anonymous: await ask(tokens.anonymous),
    member: await ask(tokens.member),
    admin: await ask(tokens.admin),
  };
}

const feature = (access: Access) =>
  defineFeature({ name: access, access, base: `/${access}`, routes: router() });

describe("createApp({ features })", () => {
  it("lets in the callers that a feature's access names, whatever the order of the list", async () => {
    for (const order of [
      ["public", "session", "admin"],
      ["admin", "session", "public"],
    ] as const) {
      const app = createApp({ features: order.map(feature) });
      expect(await statuses(app, "/api/v1/public")).toEqual({
        anonymous: 200,
        member: 200,
        admin: 200,
      });
      expect(await statuses(app, "/api/v1/session")).toEqual({
        anonymous: 401,
        member: 200,
        admin: 200,
      });
      expect(await statuses(app, "/api/v1/admin")).toEqual({
        anonymous: 401,
        member: 403,
        admin: 200,
      });
      expect(await statuses(app, "/api/v1/nothing-here")).toEqual({
        anonymous: 401,
        member: 404,
        admin: 404,
      });
    }
  });

  it("guards an admin feature mounted at the root of the API", async () => {
    const routes = new Hono<AppEnv>().get("/reports", (c) => c.text("answered"));
    const app = createApp({
      features: [defineFeature({ name: "reports", access: "admin", base: "/", routes })],
    });
    expect(await statuses(app, "/api/v1/reports")).toEqual({
      anonymous: 401,
      member: 403,
      admin: 200,
    });
  });

  it("leaves routers that the app still mounts by hand as they were", async () => {
    const app = createApp({
      features: [feature("session")],
      routes(byHand) {
        byHand.route("/api/v1/webhook", router());
        byHand.route("/webhook", router());
      },
    });
    const open = { anonymous: 200, member: 200, admin: 200 };
    expect(await statuses(app, "/api/v1/webhook")).toEqual(open);
    expect(await statuses(app, "/webhook")).toEqual(open);
    expect((await statuses(app, "/api/v1/session")).anonymous).toBe(401);

    const handWired = createApp({ routes: (byHand) => byHand.route("/api/v1/webhook", router()) });
    expect((await statuses(handWired, "/api/v1/nothing-here")).anonymous).toBe(404);
  });

  it("does not start while a loaded feature is in no app", () => {
    const forgotten = defineFeature({ name: "forgotten", access: "session" });
    expect(() => createApp({ features: [feature("session")] })).toThrow(
      /not in the app: forgotten\./,
    );
    expect(() => createApp({ features: [forgotten] })).not.toThrow();
  });

  it("answers any website on a feature's openCorsPaths", async () => {
    const pixel = defineFeature({
      name: "pixel",
      access: "public",
      path: "/pixel",
      routes: router(),
      openCorsPaths: ["/pixel"],
    });
    const app = createApp({ features: [pixel, feature("public")] });
    const allowed = async (path: string) =>
      (await app.request(path, { headers: { origin: "https://customer.example" } })).headers.get(
        "access-control-allow-origin",
      );
    expect(await allowed("/pixel")).toBe("*");
    expect(await allowed("/api/v1/public")).toBeNull();
  });
});

describe("a feature's MCP tools", () => {
  const tool = (name: string) =>
    defineTools(name, (server, caller) => {
      server.registerTool(name, { inputSchema: z.object({}) }, async () => ({
        content: [{ type: "text", text: caller.user.email }],
      }));
    });
  const server = () => new McpServer({ name: "test", version: "1.0.0" });

  async function connect(app: Hono<AppEnv>, userId: number) {
    const { secret } = await createApiKey({ userId, name: "Laptop" });
    const client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(resourceUrl()), {
        fetch: async (url, init) => app.request(url.toString(), init),
        requestInit: { headers: { authorization: `Bearer ${secret}` } },
      }),
    );
    return client;
  }

  it("are served to the callers its access names, and know who called", async () => {
    const features = [
      defineFeature({ name: "notes", access: "session", tools: tool("list_notes") }),
      defineFeature({ name: "purge", access: "admin", tools: tool("purge_notes") }),
    ];
    const app = createApp({ features: [...features, mcpFeature(features, server)] });

    const asMember = await connect(app, member.id);
    const asAdmin = await connect(app, admin.id);
    const names = async (client: Client) =>
      (await client.listTools()).tools.map(({ name }) => name);
    expect(await names(asMember)).toEqual(["list_notes"]);
    expect(await names(asAdmin)).toEqual(["list_notes", "purge_notes"]);
    expect((await asMember.callTool({ name: "list_notes", arguments: {} })).content).toEqual([
      { type: "text", text: member.email },
    ]);
  });

  it("stop the boot when no feature carries them, or no endpoint serves them", () => {
    const loose = tool("loose");
    const boot = (features: Feature[]) =>
      createApp({ features: [...features, mcpFeature(features, server)] });
    expect(() => boot([])).toThrow(/defined but not served: loose\./);

    const notes = defineFeature({ name: "notes", access: "session", tools: loose });
    expect(() => createApp({ features: [notes] })).toThrow(/defined but not served: loose\./);
    expect(() => boot([notes])).not.toThrow();
  });
});

/*
 * Mistakes that must not compile. `pnpm typecheck` checks them: it fails when
 * a `@ts-expect-error` has no error under it. Nothing here runs.
 */
export function mistakesInAFeature(routes: Hono<AppEnv>, chosenLater: string) {
  // @ts-expect-error nobody chose who may call it
  defineFeature({ name: "notes", base: "/notes", routes });
  // @ts-expect-error a slice with only jobs names its access too
  defineFeature({ name: "notes" });
  // @ts-expect-error not one of the three
  defineFeature({ name: "notes", access: "private", base: "/notes", routes });
  // @ts-expect-error `string` could be anything
  defineFeature({ name: "notes", access: chosenLater, base: "/notes", routes });
  // @ts-expect-error the router has no mount path
  defineFeature({ name: "notes", access: "session", routes });
  // @ts-expect-error the path has no router
  defineFeature({ name: "notes", access: "session", base: "/notes" });
  // @ts-expect-error it would be mounted at /api/v1notes, outside the guard
  defineFeature({ name: "notes", access: "session", base: "notes", routes });
  // @ts-expect-error the session guard does not cover a path outside /api/v1
  defineFeature({ name: "notes", access: "session", path: "/notes", routes });
  // @ts-expect-error a job is a `defineJob()` definition
  defineFeature({ name: "notes", access: "session", jobs: [async () => {}] });
  // @ts-expect-error tools come from `defineTools()`, which tracks them
  defineFeature({ name: "notes", access: "session", tools: () => {} });
}
