import { defineFeature, takeTools, type Feature } from "../feature";
import { createMcpRoutes, MCP_OPEN_CORS_PATHS, type McpRoutesOptions } from "./mcp.routes";

/**
 * The MCP endpoint and its OAuth routes. `server` builds the app's own server
 * for one caller, and the tools of `features` are added to it.
 */
export function mcpFeature(
  features: readonly Feature[],
  server: McpRoutesOptions["server"],
): Feature {
  takeTools(features);
  return defineFeature({
    name: "mcp",
    // Every request carries an OAuth access token or an API key, which the endpoint checks.
    access: "public",
    path: "/",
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
