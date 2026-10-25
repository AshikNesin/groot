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
import { bootstrap } from "@groot/core/bootstrap";
import { migrateD1 } from "@groot/core/database/d1";
import { logger } from "@groot/core/logger";
import { r2Storage } from "@groot/core/storage/r2";
import { runTick } from "@groot/jobs/server/tick";
import { migrations } from "../../drizzle";
import { appConfig } from "./config";
import { createWebApp, registerJobHandlers } from "./app";

/**
 * Cloudflare Workers entry (also runs on celld): D1 for the database, an R2
 * bucket for uploads, Static Assets for the client, one cron trigger for the
 * job tick. Pending migrations are applied on the first request of an isolate,
 * so `wrangler deploy` is the whole deploy. See `wrangler.jsonc` for bindings.
 */
export interface WorkerBindings {
  DB: D1Database;
  STORAGE?: R2Bucket;
  [key: string]: unknown;
}

let ready: Promise<ReturnType<typeof createWebApp>> | undefined;

/** Bootstrap once per isolate; later requests reuse the app. */
function init(bindings: WorkerBindings) {
  ready ??= (async () => {
    bootstrap({
      env: bindings as Record<string, string | undefined>,
      config: appConfig,
      db: drizzle(bindings.DB),
      storage: bindings.STORAGE ? r2Storage(bindings.STORAGE) : undefined,
      reportError: (error, context) => Sentry.captureException(error, { extra: context }),
      prettyLogs: false,
    });
    const applied = await migrateD1(bindings.DB, migrations);
    if (applied.length > 0) logger.info({ applied }, "Database migrations applied");
    registerJobHandlers();
    return createWebApp();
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

export default Sentry.withSentry(
  (bindings: WorkerBindings) => ({
    dsn: typeof bindings.SENTRY_DSN === "string" ? bindings.SENTRY_DSN : undefined,
    release: typeof bindings.SENTRY_RELEASE === "string" ? bindings.SENTRY_RELEASE : undefined,
    sendDefaultPii: true,
  }),
  handler,
);
