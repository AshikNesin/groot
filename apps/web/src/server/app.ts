import { Hono } from "hono";
import { createApp, type CreateAppOptions } from "@groot/core/app";
import type { AppEnv } from "@groot/core/types";
import { jwtAuthMiddleware } from "@groot/core/middlewares/jwt-auth.middleware";
import authRoutes from "@groot/core/auth/auth.routes";
import passkeyRoutes from "@groot/core/passkey/passkey.routes";
import storageRoutes from "@groot/core/storage/storage.routes";
import appSettingsRoutes from "@groot/core/settings/app-settings.routes";
import { jobRoutes } from "@groot/jobs/server/routes";
import todoRoutes from "./api/todo/todo.routes";
import { registerTodoJobs } from "./api/todo/todo.jobs";

/** Register every feature's job handlers. Call before `startWorkers()` / the first tick. */
export function registerJobHandlers(): void {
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
