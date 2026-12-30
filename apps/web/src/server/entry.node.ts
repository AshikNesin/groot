import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener, serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { env } from "@groot/core/env";
import { config } from "@groot/core/config";
import { logger } from "@groot/core/logger";
import { startLogExportFromEnv } from "@groot/core/logger/otlp";
import { markShuttingDown } from "@groot/core/app";
import { memoryRateLimitStore } from "@groot/core/rate-limit/store";
import { peerClientAddress } from "@groot/core/utils/client-ip";
import type { ErrorReporter } from "@groot/core/errors";
import { localStorage, uploadsRoot } from "@groot/core/storage/node";
import { notificationService } from "@groot/core/notification/notification.service";
import { startWorkers, stopWorkers } from "@groot/jobs/server/worker";
import { startWebApp } from "./app";
import { openDatabase } from "./db/node";
import { isAssetRequest, isServerRoute } from "./static-assets";

/**
 * Node entry: SQLite on disk, uploads on the local filesystem, jobs on a
 * poller. In development Vite serves the client with HMR on the same port;
 * in production the built client is served from `dist/client`.
 */

if (existsSync(".env")) process.loadEnvFile(".env");

const here = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";

// Sentry is loaded below only when a DSN is configured: importing @sentry/node
// costs tens of MB of RSS even with nothing to send, and most self-hosted
// instances run without error reporting. Until it initialises, this slot is a
// no-op — the same outcome as calling Sentry before init().
let captureException: ErrorReporter | undefined;

// scripts/build.mjs bakes the release it uploads source maps under into
// `process.env.SENTRY_RELEASE`; listing it first keeps a runtime value winning.
const app = startWebApp({
  env: { SENTRY_RELEASE: process.env.SENTRY_RELEASE, ...process.env },
  db: (validated) => openDatabase(validated.DATABASE_URL),
  storage: (validated) => localStorage(uploadsRoot(validated)),
  reportError: (error, context) => captureException?.(error, context),
  // The socket peer, or the hop a TRUSTED_PROXIES proxy vouches for.
  clientAddress: peerClientAddress((c) => getConnInfo(c).remote.address),
  rateLimitStore: memoryRateLimitStore(),
});

if (config.sentry.dsn) {
  const Sentry = await import("@sentry/node");
  Sentry.init({
    dsn: config.sentry.dsn,
    release: config.sentry.release,
    environment: env.NODE_ENV,
    // Sentry 11 dropped sendDefaultPii: its dataCollection defaults already
    // attach user info, cookies and headers.
  });
  captureException = (error, extra) => Sentry.captureException(error, { extra });
}
// OpenTelemetry log export, on when OTEL_EXPORTER_OTLP_(LOGS_)ENDPOINT is set.
const logExport = startLogExportFromEnv();

const port = config.app.port;
const clientRoot = path.resolve(process.cwd(), "apps/web");

async function main(): Promise<void> {
  const server = isProduction ? await createProductionServer() : await createDevServer();

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });
  logger.info(`Server is running on http://localhost:${port}`);

  if (config.jobs.enabled) {
    await startWorkers();
  } else {
    logger.info("Job queue disabled (config.jobs.enabled = false)");
  }

  if (isProduction) {
    notificationService
      .sendServerStartupNotification(port, env.NODE_ENV)
      .catch((error: unknown) =>
        logger.error({ err: error }, "Failed to send startup notification"),
      );
  }

  // The process is `serving`, then `draining` from the first SIGTERM/SIGINT
  // until it exits. A second signal while draining (Ctrl+C again, or an
  // orchestrator's SIGINT after its SIGTERM) exits at once instead of starting
  // a second drain that would close the closed server and cut the first short.
  let lifecycle: "serving" | "draining" = "serving";
  const shutdown = async (signal: string) => {
    if (lifecycle === "draining") {
      logger.warn(`${signal} received while shutting down. Exiting now.`);
      process.exit(1);
    }
    lifecycle = "draining";
    logger.info(`${signal} received. Shutting down gracefully...`);
    markShuttingDown();
    // Give the load balancer a moment to stop routing traffic here.
    if (isProduction) await new Promise((r) => setTimeout(r, 2000));
    await stopWorkers();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await logExport?.stop();
    process.exit(0);
  };
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => void shutdown(signal));
  }
}

/** Production: Hono serves the API and the built client (SPA fallback to index.html). */
async function createProductionServer(): Promise<http.Server> {
  const clientDist = [
    path.resolve(here, "../client"),
    path.resolve(process.cwd(), "dist/client"),
  ].find((candidate) => existsSync(path.join(candidate, "index.html")));
  if (!clientDist) throw new Error("Client build not found. Run `pnpm build` first.");
  const indexHtml = readFileSync(path.join(clientDist, "index.html"), "utf8");

  app.use(
    "/*",
    serveStatic({
      root: path.relative(process.cwd(), clientDist) || ".",
      // `pnpm build` stores each text asset as .br and .gz too: send those
      // bytes to a browser that accepts them, and compress nothing here.
      precompressed: true,
      onFound: (filePath, c) => {
        // Hashed assets can be cached forever; everything else must revalidate.
        c.header(
          "Cache-Control",
          filePath.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
        );
      },
    }),
  );
  app.get("*", (c) => {
    if (isServerRoute(c.req.path, config.mcp.path)) return c.notFound();
    // A missing build file must 404, not get index.html with a 200: a stale
    // tab importing an old chunk would run HTML as JS, and a CDN would cache
    // that HTML under the asset's URL.
    if (isAssetRequest(c.req.path)) {
      return c.text("Not found", 404, { "Cache-Control": "no-store" });
    }
    return c.html(indexHtml, 200, { "Cache-Control": "no-cache" });
  });

  return serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () => undefined) as http.Server;
}

/** Development: Vite in middleware mode handles everything the app does not (`isServerRoute`). */
async function createDevServer(): Promise<http.Server> {
  const { createServer: createViteServer } = await import("vite-plus");
  const server = http.createServer();
  const api = getRequestListener(app.fetch);

  let ws: Record<string, unknown> = { port: port + 1 };
  const tunnel = process.env.VITE_HMR_URL;
  const portless = process.env.PORTLESS_URL;
  if (tunnel) {
    ws = { server, protocol: "wss", host: tunnel, clientPort: 443 };
  } else if (portless) {
    try {
      const url = new URL(portless);
      ws = {
        server,
        protocol: url.protocol === "https:" ? "wss" : "ws",
        host: url.hostname,
        clientPort: url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80,
      };
    } catch (error) {
      logger.warn({ err: error }, "Failed to parse PORTLESS_URL for HMR config");
    }
  }

  const vite = await createViteServer({
    root: clientRoot,
    configFile: path.resolve(process.cwd(), "vite.config.ts"),
    server: { middlewareMode: { server }, ws } as never,
    appType: "custom",
  });

  const template = () => readFileSync(path.join(clientRoot, "index.html"), "utf8");
  server.on("request", (req, res) => {
    const url = req.url ?? "/";
    if (isServerRoute(url, config.mcp.path)) {
      void api(req, res);
      return;
    }
    vite.middlewares(req, res, () => {
      vite
        .transformIndexHtml(url, template())
        .then((html) => {
          res.setHeader("Content-Type", "text/html");
          res.end(html);
        })
        .catch((error: unknown) => {
          res.statusCode = 500;
          res.end(error instanceof Error ? error.stack : String(error));
        });
    });
  });

  logger.info("Vite dev middleware enabled");
  return server;
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, "Failed to start server");
  process.exit(1);
});
