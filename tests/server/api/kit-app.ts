import { Hono } from "hono";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import { createApp, type CreateAppOptions } from "@groot/core/app";
import authRoutes from "@groot/core/auth/auth.routes";
import { setConfig } from "@groot/core/config";
import mcpAccountRoutes from "@groot/core/mcp/mcp-account.routes";
import { createMcpRoutes, MCP_OPEN_CORS_PATHS, type McpCaller } from "@groot/core/mcp/mcp.routes";
import passkeyRoutes from "@groot/core/passkey/passkey.routes";
import { requireSession } from "@groot/core/session";
import appSettingsRoutes from "@groot/core/settings/app-settings.routes";
import storageRoutes from "@groot/core/storage/storage.routes";
import type { AppEnv } from "@groot/core/types";
import { jobRoutes } from "@groot/jobs/server/routes";
import type { TestApp } from "./client";

// `tests/server/setup.ts` boots the project's own app, so its config is in force until here.
setConfig();

function createMcpServer(caller: McpCaller): McpServer {
  const server = new McpServer({ name: "kit", version: "1.0.0" });
  server.registerTool(
    "whoami",
    {
      inputSchema: z.object({}),
      outputSchema: z.object({ email: z.string(), via: z.enum(["oauth", "api_key"]) }),
    },
    async () => ({
      content: [],
      structuredContent: { email: caller.user.email, via: caller.via },
    }),
  );
  return server;
}

/**
 * An app that mounts every kit route, with the kit's default config and fresh
 * rate-limit counters, for the tests that sync to child projects. They never
 * use the project's own app: a child replaces groot's demo, sets its own config
 * and mounts only the routes it needs. Pass `clientAddress` to say who each
 * request is from.
 */
export function createTestApp(options: Omit<CreateAppOptions, "routes"> = {}): TestApp {
  return createApp({
    ...options,
    openCorsPaths: MCP_OPEN_CORS_PATHS,
    routes(app) {
      app.route("/api/v1/auth", authRoutes);
      app.route("/api/v1/passkey", passkeyRoutes);
      app.route("/", createMcpRoutes({ server: createMcpServer }));

      const api = new Hono<AppEnv>();
      api.use(requireSession);
      api.route("/jobs", jobRoutes);
      api.route("/storage", storageRoutes);
      api.route("/settings", appSettingsRoutes);
      api.route("/mcp", mcpAccountRoutes);
      app.route("/api/v1", api);
    },
  });
}
