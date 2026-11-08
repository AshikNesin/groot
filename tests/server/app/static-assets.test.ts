import { describe, expect, it } from "vite-plus/test";
import { isAssetRequest } from "../../../apps/web/src/server/static-assets";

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
