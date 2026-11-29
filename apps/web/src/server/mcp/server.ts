import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import type { McpCaller } from "@groot/core/mcp/mcp.routes";
import { registerTodoTools } from "../api/todo/todo.mcp";

/**
 * The app's MCP server, built once per request for the signed-in `caller`
 * (an OAuth app or an API key; `caller.user` is the account). Register each
 * feature's tools here, the way `registerJobHandlers()` registers its jobs;
 * a tool that acts on the user's own data takes `caller` too.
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

  registerTodoTools(server);
  // add future feature tools here: registerPostTools(server, caller), ...
  return server;
}
