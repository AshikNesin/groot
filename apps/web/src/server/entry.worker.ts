import type {
  D1Database,
  ExecutionContext,
  ExportedHandler,
  R2Bucket,
  Request as WorkerRequest,
  Response as WorkerResponse,
  ScheduledController,
} from "@cloudflare/workers-types";
import { drizzle } from "drizzle-orm/d1";
import * as Sentry from "@sentry/cloudflare";
import { config } from "@groot/core/config";
import { env } from "@groot/core/env";
import { migrateD1 } from "@groot/core/database/d1";
import { logger } from "@groot/core/logger";
import { r2Storage } from "@groot/core/storage/r2";
import { cloudflareRateLimitStore } from "@groot/core/rate-limit/cloudflare";
import { cloudflareClientAddress } from "@groot/core/utils/client-ip";
import { runTick } from "@groot/jobs/server/tick";
import { migrations } from "../../drizzle";
import { startWebApp } from "./app";

/**
 * Cloudflare Workers entry: D1 for the database, an R2
 * bucket for uploads, Static Assets for the client, one cron trigger for the
 * job tick. Pending migrations are applied on the first request of an isolate,
 * so `wrangler deploy` is the whole deploy. See `wrangler.jsonc` for bindings.
 */
export interface WorkerBindings {
  DB: D1Database;
  STORAGE?: R2Bucket;
  [key: string]: unknown;
}

type WebApp = ReturnType<typeof startWebApp>;

let app: WebApp | undefined;
let ready: Promise<WebApp> | undefined;

/** Boot once per isolate, synchronously, so the Sentry options can read `config`. */
function boot(bindings: WorkerBindings): WebApp {
  if (!app) {
    app = startWebApp({
      env: bindings as Record<string, string | undefined>,
      db: drizzle(bindings.DB),
      storage: bindings.STORAGE ? r2Storage(bindings.STORAGE) : undefined,
      reportError: (error, context) => Sentry.captureException(error, { extra: context }),
      clientAddress: cloudflareClientAddress,
      // AUTH_/STORAGE_/UPLOAD_RATE_LIMITER when bound (wrangler.jsonc), else per-isolate memory.
      rateLimitStore: cloudflareRateLimitStore(bindings),
    });
  }
  return app;
}

/** Boot, then apply pending migrations once per isolate; later requests reuse the app. */
function init(bindings: WorkerBindings) {
  ready ??= (async () => {
    const booted = boot(bindings);
    const applied = await migrateD1(bindings.DB, migrations);
    if (applied.length > 0) logger.info({ applied }, "Database migrations applied");
    return booted;
  })().catch((error: unknown) => {
    ready = undefined; // let the next request retry instead of caching the failure
    throw error;
  });
  return ready;
}

const handler = {
  async fetch(request: WorkerRequest, bindings: WorkerBindings, ctx: ExecutionContext) {
    const app = await init(bindings);
    // Hono speaks the standard fetch types; the Workers runtime types are a superset.
    const response = await app.fetch(request as unknown as Request, bindings, ctx);
    return response as unknown as WorkerResponse;
  },
  scheduled(_controller: ScheduledController, bindings: WorkerBindings, ctx: ExecutionContext) {
    ctx.waitUntil(init(bindings).then(() => runTick()));
  },
} satisfies ExportedHandler<WorkerBindings>;

export default Sentry.withSentry((bindings: WorkerBindings) => {
  boot(bindings);
  return {
    dsn: config.sentry.dsn || undefined,
    release: config.sentry.release,
    environment: env.NODE_ENV,
    // Sentry 11 dropped sendDefaultPii: its dataCollection defaults already
    // attach user info, cookies and headers.
  };
}, handler);
