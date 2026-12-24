import { createApp, type CreateAppOptions } from "@groot/core/app";
import { authFeature } from "@groot/core/auth/auth.feature";
import { bootstrap, type BootstrapOptions } from "@groot/core/bootstrap";
import { mcpAccountFeature } from "@groot/core/mcp/mcp-account.feature";
import { mcpFeature } from "@groot/core/mcp/mcp.feature";
import { passkeyFeature } from "@groot/core/passkey/passkey.feature";
import { appSettingsFeature } from "@groot/core/settings/app-settings.feature";
import { storageFeature } from "@groot/core/storage/storage.feature";
import { registerJobs } from "@groot/jobs/server";
import { jobsFeature } from "@groot/jobs/server/feature";
import { todosFeature } from "./api/todo/todo.feature";
import { createMcpServer } from "./mcp/server";
import { appConfig } from "./config";

/** Everything the app does. The boot fails when a feature it loads is missing here. */
const features = [
  authFeature,
  passkeyFeature,
  todosFeature,
  jobsFeature,
  storageFeature,
  appSettingsFeature,
  mcpAccountFeature,
];

/**
 * What a runtime supplies: its env source and adapters, and how the HTTP app
 * tells clients apart (`clientAddress`, `rateLimitStore`). Everything else is
 * the app's.
 */
export type WebRuntime = Omit<BootstrapOptions, "config"> &
  Pick<CreateAppOptions, "clientAddress" | "rateLimitStore">;

/**
 * The one boot sequence for the Node and Workers entries, the scripts and the
 * test setup: bootstrap core with the app config, register the jobs, and build
 * the HTTP app.
 */
export function startWebApp(runtime: WebRuntime) {
  const { clientAddress, rateLimitStore, ...adapters } = runtime;
  bootstrap({ ...adapters, config: appConfig });
  registerJobs(features.flatMap((feature) => feature.jobs));
  return createWebApp({ clientAddress, rateLimitStore });
}

/** The HTTP app shared by the Node and Workers entries. */
export function createWebApp(options: Omit<CreateAppOptions, "features" | "routes"> = {}) {
  return createApp({
    ...options,
    features: [...features, mcpFeature(features, createMcpServer)],
  });
}
