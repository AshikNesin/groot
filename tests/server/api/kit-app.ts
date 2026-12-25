import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import { createApp, type CreateAppOptions } from "@groot/core/app";
import { authFeature } from "@groot/core/auth/auth.feature";
import { mcpAccountFeature } from "@groot/core/mcp/mcp-account.feature";
import { mcpFeature } from "@groot/core/mcp/mcp.feature";
import type { McpCaller } from "@groot/core/mcp/mcp.routes";
import { passkeyFeature } from "@groot/core/passkey/passkey.feature";
import { appSettingsFeature } from "@groot/core/settings/app-settings.feature";
import { storageFeature } from "@groot/core/storage/storage.feature";
import { jobsFeature } from "@groot/jobs/server/feature";
import { resetBootConfigToKitDefaults } from "../fixtures/test-db";
import type { TestApp } from "./client";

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
 * An app of every kit feature, with the kit's default config and fresh
 * rate-limit counters, for the tests that sync to child projects. They never
 * use the project's own app: a child replaces groot's demo, sets its own config
 * and lists only the features it needs. Pass `clientAddress` to say who each
 * request is from.
 */
export function createTestApp(
  options: Omit<CreateAppOptions, "features" | "routes"> = {},
): TestApp {
  // `tests/server/setup.ts` boots the project's own app, so its config is in
  // force until the first kit app is created for this file (unless the test
  // already called `setConfig(overrides)`).
  resetBootConfigToKitDefaults();
  return createApp({
    ...options,
    features: [
      authFeature,
      passkeyFeature,
      jobsFeature,
      storageFeature,
      appSettingsFeature,
      mcpAccountFeature,
      mcpFeature([], createMcpServer),
    ],
  });
}
