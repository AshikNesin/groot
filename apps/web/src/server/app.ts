import { Hono } from "hono";
import { createApp, type CreateAppOptions } from "@groot/core/app";
import { bootstrap, type BootstrapOptions } from "@groot/core/bootstrap";
import type { AppEnv } from "@groot/core/types";
import { jwtAuthMiddleware } from "@groot/core/middlewares/jwt-auth.middleware";
import authRoutes from "@groot/core/auth/auth.routes";
import passkeyRoutes from "@groot/core/passkey/passkey.routes";
import storageRoutes from "@groot/core/storage/storage.routes";
import appSettingsRoutes from "@groot/core/settings/app-settings.routes";
import { jobRoutes } from "@groot/jobs/server/routes";
import todoRoutes from "./api/todo/todo.routes";
import { registerTodoJobs } from "./api/todo/todo.jobs";
import { appConfig } from "./config";

/**
 * What a runtime supplies: its env source and adapters, and how the HTTP app
 * tells clients apart (`clientAddress`, `rateLimitStore`). Everything else is
 * the app's.
 */
export type WebRuntime = Omit<BootstrapOptions, "config"> &
  Pick<CreateAppOptions, "clientAddress" | "rateLimitStore">;

/**
 * The one boot sequence for the Node and Workers entries, the scripts and the
 * test setup: bootstrap core with the app config, register job handlers, and
 * build the HTTP app.
 */
export function startWebApp(runtime: WebRuntime) {
  const { clientAddress, rateLimitStore, ...adapters } = runtime;
  bootstrap({ ...adapters, config: appConfig });
  registerJobHandlers();
  return createWebApp({ clientAddress, rateLimitStore });
}

/** Register every feature's job handlers. Runs before `startWorkers()` / the first tick. */
function registerJobHandlers(): void {
  registerTodoJobs();
  // add future feature job registrations here: registerPostJobs(), ...
}

/** The HTTP app shared by the Node and Workers entries. */
export function createWebApp(options: Omit<CreateAppOptions, "routes"> = {}) {
  return createApp({
    ...options,
    routes(app) {
      // Public
      app.route("/api/v1/auth", authRoutes);
      app.route("/api/v1/passkey", passkeyRoutes);

      // Protected (JWT cookie or bearer token)
      const api = new Hono<AppEnv>();
      api.use(jwtAuthMiddleware);
      api.route("/todos", todoRoutes);
      api.route("/jobs", jobRoutes);
      api.route("/storage", storageRoutes);
      api.route("/settings", appSettingsRoutes);
      app.route("/api/v1", api);
    },
  });
}
