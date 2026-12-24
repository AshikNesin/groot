import { config } from "../config";
import { defineFeature, takeTools, type Feature } from "../feature";
import { createMcpRoutes, MCP_OPEN_CORS_PATHS, type McpRoutesOptions } from "./mcp.routes";
import { resourceUrl } from "./tokens";

/**
 * The MCP endpoint and its OAuth routes. `server` builds the app's own server
 * for one caller, and the tools of `features` are added to it.
 */
export function mcpFeature(
  features: readonly Feature[],
  server: McpRoutesOptions["server"],
): Feature {
  takeTools(features);
  const { pathname } = new URL(resourceUrl());
  return defineFeature({
    name: "mcp",
    access: "public",
    path: "/",
    open: [
      "GET /.well-known/oauth-protected-resource",
      ...(pathname === "/"
        ? []
        : [`GET /.well-known/oauth-protected-resource${pathname}` as const]),
      "GET /.well-known/oauth-authorization-server",
      "GET /oauth/authorize",
      "POST /oauth/token",
      "POST /oauth/revoke",
      "POST /oauth/register",
      // The endpoint. Every request carries an OAuth access token or an API key, which it checks.
      `ALL /${config.mcp.path.replace(/^\//, "")}` as const,
    ],
    openCorsPaths: MCP_OPEN_CORS_PATHS,
    routes: createMcpRoutes({
      server: async (caller) => {
        const mcpServer = await server(caller);
        for (const { access, tools } of features) {
          if (access !== "admin" || caller.user.isAdmin) tools?.register(mcpServer, caller);
        }
        return mcpServer;
      },
    }),
  });
}
