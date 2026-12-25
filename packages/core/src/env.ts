import { z } from "zod";
import { PRIVATE_NETWORKS, proxyEntryProblem } from "./utils/client-address";

/**
 * Environment variables, validated once at boot.
 *
 * The same schema runs on Node (`process.env`, with `.env` loaded by the Node
 * entry) and on Cloudflare Workers (the `env` bindings object). Outside
 * production, unset secrets are generated randomly for the process, so a fresh
 * checkout boots with zero configuration and no credential is baked into the
 * codebase. Production requires both secrets to be set explicitly.
 *
 * Only secrets and deployment facts belong here, and every key is read
 * through the validated `env` (or surfaced through `defaultConfig()`), never
 * from `process.env`. Tunables with defaults belong in `AppConfig`.
 * Build-time variables (`SOURCE_COMMIT`, `SENTRY_AUTH_TOKEN`, ...) are read
 * by the build scripts and are not part of this schema.
 */

export const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal", "silent"] as const;

/** 32 random bytes as hex: a secret with enough entropy for HS256 and quick tests. */
function randomSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Development-only fallbacks, generated at load rather than written into the
 * source. `parseEnv` refuses them in production. Each process gets fresh
 * secrets, so restarting the server ends development sessions; set
 * `JWT_SECRET_KEY` and `ADMIN_AUTH_KEY` in `.env` for stable local values.
 *
 * @deprecated Read `parseEnv({}).JWT_SECRET_KEY` or `parseEnv({}).ADMIN_AUTH_KEY`
 * directly. The name stays exported so code that imported it keeps working.
 */
export const DEV_DEFAULTS = {
  JWT_SECRET_KEY: randomSecret(),
  ADMIN_AUTH_KEY: randomSecret(),
};

/**
 * Where the Node runtime keeps SQLite when `DATABASE_URL` is unset: `data/dev.db`
 * in the checkout during development, `/data/prod.db` in production, so a host
 * only has to mount a persistent volume at `/data`.
 */
export function defaultDatabaseUrl(nodeEnv?: string): string {
  return nodeEnv === "production" ? "file:/data/prod.db" : "file:./data/dev.db";
}

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** SQLite file for the Node runtime. Ignored on Workers, which bind D1. Default: `defaultDatabaseUrl()`. */
  DATABASE_URL: z.string().optional(),
  /** Node only: where uploads live. Default: `./local/uploads` in development, `uploads/` next to the SQLite file in production (`/data/uploads`). */
  UPLOADS_DIR: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(3000),
  JWT_SECRET_KEY: z.string().min(32, "must be at least 32 characters").optional(),
  ADMIN_AUTH_KEY: z.string().min(1).optional(),
  /** Passkey relying party. */
  RP_NAME: z.string().default("Groot"),
  /** The passkey domain. Default: `ORIGIN`'s hostname; set it to share passkeys with a parent domain. */
  RP_ID: z.string().optional(),
  ORIGIN: z.url().default("http://localhost:3000"),
  /** Comma-separated list. Empty allows only the app's own `ORIGIN`. */
  CORS_ALLOWED_ORIGINS: z.string().default(""),
  /**
   * Comma-separated proxies whose `X-Forwarded-For` names the client: IPv4
   * or IPv6 addresses or ranges (`10.0.0.0/8`, `fd00::/8`). Unset trusts
   * `PRIVATE_NETWORKS` (loopback and private ranges); `none` trusts no proxy,
   * so the client is always the socket peer.
   */
  TRUSTED_PROXIES: z
    .string()
    .optional()
    .transform((list): string[] => {
      if (list === undefined) return [...PRIVATE_NETWORKS];
      if (list.trim().toLowerCase() === "none") return [];
      return list
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    })
    .superRefine((entries, ctx) => {
      for (const entry of entries) {
        const message = proxyEntryProblem(entry);
        if (message !== undefined) ctx.addIssue({ code: "custom", message });
      }
    }),
  LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
  /** Error reporting; surfaced as `config.sentry`, which both entries read. */
  SENTRY_DSN: z.string().optional(),
  /** Must match the release source maps were uploaded under. The Node bundle bakes in its build's release as the default. */
  SENTRY_RELEASE: z.string().optional(),
  /**
   * The AI gateway and default model, for app code that builds an `@groot/ai`
   * client (`new AI({ account: gatewayAccount(env), model })`). tiny-ai-gateway
   * is used when its URL is set, and its key is optional; Cloudflare AI Gateway
   * needs all three of its values. `@groot/ai` reads no variable by itself.
   */
  TINY_AIGW_BASE_URL: z.string().optional(),
  TINY_AIGW_API_KEY: z.string().optional(),
  CLOUDFLARE_API_KEY: z.string().optional(),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_GATEWAY_ID: z.string().optional(),
  DEFAULT_MODEL: z.string().optional(),
  /**
   * OpenTelemetry log export (Node only, `@groot/core/logger/otlp`): an
   * endpoint turns it on. Only the standard `OTEL_*` names are read; the
   * exporter itself also reads `OTEL_EXPORTER_OTLP_(LOGS_)HEADERS`,
   * `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`.
   */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: z.string().optional(),
  OTEL_EXPORTER_OTLP_PROTOCOL: z.string().optional(),
  OTEL_EXPORTER_OTLP_LOGS_PROTOCOL: z.string().optional(),
  OTEL_LOGS_EXPORTER: z.string().optional(),
  /** Pushover push notifications (`@groot/core/notification`); both unset turns them off. */
  PUSHOVER_USER_KEY: z.string().optional(),
  PUSHOVER_API_TOKEN: z.string().optional(),
});

type ParsedEnv = z.infer<typeof envSchema>;

export type Env = Omit<
  ParsedEnv,
  "DATABASE_URL" | "JWT_SECRET_KEY" | "ADMIN_AUTH_KEY" | "RP_ID"
> & {
  DATABASE_URL: string;
  RP_ID: string;
  JWT_SECRET_KEY: string;
  ADMIN_AUTH_KEY: string;
  /**
   * `NODE_ENV` was set to `development` by the operator. It is false when the
   * variable is unset, even though `NODE_ENV` then defaults to development:
   * what a deployment forgot to set is not a request for developer output.
   */
  isDevelopment: boolean;
};

export type EnvSource = Record<string, string | undefined>;

/** Parse and validate an environment source. Throws with every problem listed. */
export function parseEnv(source: EnvSource): Env {
  // Hosting platforms often set unused variables to "". Treat empty as unset.
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "string" && value !== "") cleaned[key] = value;
  }

  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join("\n")}`);
  }

  const parsed = result.data;
  const isProduction = parsed.NODE_ENV === "production";
  const missing: string[] = [];

  const secret = (key: keyof typeof DEV_DEFAULTS): string => {
    const value = parsed[key];
    if (value) return value;
    if (isProduction) {
      missing.push(key);
      return "";
    }
    return DEV_DEFAULTS[key];
  };

  const env: Env = {
    ...parsed,
    DATABASE_URL: parsed.DATABASE_URL ?? defaultDatabaseUrl(parsed.NODE_ENV),
    JWT_SECRET_KEY: secret("JWT_SECRET_KEY"),
    ADMIN_AUTH_KEY: secret("ADMIN_AUTH_KEY"),
    RP_ID: parsed.RP_ID ?? new URL(parsed.ORIGIN).hostname,
    isDevelopment: cleaned.NODE_ENV === "development",
  };

  if (isProduction) {
    if (!cleaned.ORIGIN) missing.push("ORIGIN");
    if (missing.length > 0) {
      throw new Error(
        `Missing required environment variables in production: ${missing.join(", ")}`,
      );
    }
    // The admin key is the only guard on user management and can be guessed
    // online, so it gets the same floor as the JWT secret it sits beside.
    if (env.ADMIN_AUTH_KEY.length < 32) {
      throw new Error(
        "Invalid environment variables:\n  ADMIN_AUTH_KEY: must be at least 32 characters",
      );
    }
  }

  return env;
}

/**
 * The active environment. Starts as development defaults so modules can be
 * imported in any order; `bootstrap()` replaces it with the real values before
 * the first request. Read `env.X` inside functions, not at module top level.
 */
export let env: Env = parseEnv({});

export function loadEnv(source: EnvSource): Env {
  env = parseEnv(source);
  return env;
}
