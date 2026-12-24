import { Hono } from "hono";
import { describe, expect, it } from "vite-plus/test";
import { listedFeatures } from "@groot/core/feature";
import { isAssetRequest, isServerRoute } from "../../../apps/web/src/server/static-assets";

/**
 * The SPA fallback's asset check: a request for build output that
 * is not on disk must 404 rather than get index.html with a 200, so the
 * fallback has to tell build files apart from client-side routes.
 */
describe("static assets", () => {
  it("tells build files apart from app routes", () => {
    expect(isAssetRequest("/assets/nope-123.js")).toBe(true);
    expect(isAssetRequest("/assets/files/inter-latin-wght-normal.woff2")).toBe(true);
    expect(isAssetRequest("/favicon.ico")).toBe(true);
    expect(isAssetRequest("/todos/42")).toBe(false);
    expect(isAssetRequest("/settings/account")).toBe(false);
    expect(isAssetRequest("/jobs")).toBe(false);
  });

  it("treats anything under /assets/ and common static extensions as build output", () => {
    expect(isAssetRequest("/assets/")).toBe(true);
    expect(isAssetRequest("/assets/chunk")).toBe(true);
    expect(isAssetRequest("/manifest.webmanifest")).toBe(true);
    expect(isAssetRequest("/robots.txt")).toBe(true);
    expect(isAssetRequest("/LOGO.PNG")).toBe(true);
    expect(isAssetRequest("/index-abc123.js.map")).toBe(true);
    // An extension only counts at the end of the path.
    expect(isAssetRequest("/notes/my.js-helper")).toBe(false);
    expect(isAssetRequest("/")).toBe(false);
  });
});

describe("server routes", () => {
  it("sends the API, the probes, MCP and its OAuth server to the app, the rest to the client", () => {
    for (const path of [
      "/api/v1/todos",
      "/health",
      "/ready",
      "/mcp",
      "/mcp?x=1",
      "/oauth/authorize?client_id=a",
      "/.well-known/oauth-authorization-server",
      "/.well-known/oauth-protected-resource/mcp",
    ]) {
      expect(isServerRoute(path), path).toBe(true);
    }
    for (const path of ["/", "/connect?request=abc", "/settings/mcp", "/mcp-notes", "/todos"]) {
      expect(isServerRoute(path), path).toBe(false);
    }
  });

  it("sends every route that a feature mounts to the app", () => {
    const paths = listedFeatures().flatMap(({ mount }) =>
      mount ? new Hono().route(mount.path, mount.routes).routes.map(({ path }) => path) : [],
    );
    expect(paths).toContain("/api/v1/todos");
    expect(paths.filter((path) => !isServerRoute(path))).toEqual([]);
  });

  it("follows a configured MCP path", () => {
    expect(isServerRoute("/ai/mcp", "/ai/mcp")).toBe(true);
    expect(isServerRoute("/mcp", "/ai/mcp")).toBe(false);
  });
});
