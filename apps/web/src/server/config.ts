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
  // Password hashing is PBKDF2, at 100,000 iterations by default: the most
  // Cloudflare Workers allows, and what fits its free-plan CPU budget. A
  // deployment that runs on Node only can afford far more cracking
  // resistance, since Node has neither limit (600,000 is the current OWASP
  // figure for PBKDF2-SHA256, about 40 ms per hash):
  //
  //   auth: { passwordIterations: 600_000 },
  //
  // Only do that if the same database will never be served by Workers: a
  // hash stores its own count, so one made on Node is verified on Workers at
  // six times the cost. Changing the count needs no migration either way: a
  // hash from another count still verifies, and the next login upgrades it.
});
