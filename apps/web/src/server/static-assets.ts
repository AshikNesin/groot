/** Requests for build output (never an app route): /assets/* and common static files. */
export function isAssetRequest(urlPath: string): boolean {
  return (
    urlPath.startsWith("/assets/") ||
    /\.(?:js|mjs|css|map|woff2?|ttf|otf|png|jpe?g|gif|webp|avif|svg|ico|json|txt|webmanifest|wasm)$/i.test(
      urlPath,
    )
  );
}

/**
 * Paths the Hono app answers itself, never the client: the API, the probes,
 * the MCP endpoint and its OAuth server. The dev server sends these to the
 * app and everything else to Vite; production 404s an unknown one instead of
 * serving index.html. `scripts/check-server-routes.ts` fails when
 * `run_worker_first` in wrangler.jsonc lists other paths.
 */
export function isServerRoute(urlPath: string, mcpPath = "/mcp"): boolean {
  const path = urlPath.split("?")[0]!;
  return (
    path.startsWith("/api/") ||
    path === "/health" ||
    path === "/ready" ||
    path === mcpPath ||
    path.startsWith("/oauth/") ||
    path.startsWith("/.well-known/")
  );
}
