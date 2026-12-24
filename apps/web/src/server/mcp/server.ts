import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import type { McpCaller } from "@groot/core/mcp/mcp.routes";

/**
 * The app's MCP server, built once per request for the signed-in `caller`
 * (an OAuth app or an API key; `caller.user` is the account). `mcpFeature()`
 * adds the tools of each feature to it.
 */
export function createMcpServer(caller: McpCaller): McpServer {
  const server = new McpServer({ name: "groot", version: "1.0.0" });

  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description: "The account this MCP connection acts as, and how it signed in.",
      inputSchema: z.object({}),
      outputSchema: z.object({ email: z.string(), via: z.enum(["oauth", "api_key"]) }),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const identity = { email: caller.user.email, via: caller.via };
      return {
        content: [{ type: "text", text: JSON.stringify(identity) }],
        structuredContent: identity,
      };
    },
  );

  return server;
}
