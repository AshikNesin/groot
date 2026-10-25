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
import { r2Storage } from "@groot/core/storage/r2.adapter";
import { runTick } from "@groot/jobs/server/tick";
import { appConfig } from "./config";
import { createWebApp, registerJobHandlers } from "./app";

/**
 * Cloudflare Workers entry: D1 for the database, an R2 bucket for uploads,
 * Static Assets for the client, one cron trigger for the job tick. See
 * `wrangler.jsonc` for the bindings.
 */
export interface WorkerBindings {
  DB: D1Database;
  STORAGE?: R2Bucket;
  [key: string]: unknown;
}

let app: ReturnType<typeof createWebApp> | undefined;

/** Bootstrap once per isolate; later requests reuse the app. */
function init(bindings: WorkerBindings) {
  if (!app) {
    bootstrap({
      env: bindings as Record<string, string | undefined>,
      config: appConfig,
      db: drizzle(bindings.DB),
      storage: bindings.STORAGE ? r2Storage(bindings.STORAGE) : undefined,
      reportError: (error, context) => Sentry.captureException(error, { extra: context }),
      prettyLogs: false,
    });
    registerJobHandlers();
    app = createWebApp();
  }
  return app;
}

const handler = {
  async fetch(request: WorkerRequest, bindings: WorkerBindings, ctx: ExecutionContext) {
    // Hono speaks the standard fetch types; the Workers runtime types are a superset.
    const response = await init(bindings).fetch(request as unknown as Request, bindings, ctx);
    return response as unknown as WorkerResponse;
  },
  scheduled(_controller: ScheduledController, bindings: WorkerBindings, ctx: ExecutionContext) {
    init(bindings);
    ctx.waitUntil(runTick());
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
