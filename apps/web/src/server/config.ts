import { defineConfig } from "@groot/core/config";

/**
 * App configuration. Anything not set here comes from `defaultConfig()` in
 * `@groot/core/config`, which derives sensible values from the environment
 * (`NODE_ENV`, `PORT`, `CORS_ALLOWED_ORIGINS`, `RP_*`, `LOG_LEVEL`, ...).
 *
 * Pass a function to branch on the validated env:
 *   defineConfig((env) => ({ jobs: { enabled: env.NODE_ENV !== "test" } }))
 */
export const appConfig = defineConfig({
  app: { name: "Groot" },
});
