import { describe, expect, it } from "vite-plus/test";
import { serverRouteProblems } from "../../../scripts/check-server-routes";

// Fixtures, not this repository's files: a child project owns both of those.
const ROUTES = `
export function isServerRoute(urlPath: string, mcpPath = "/mcp"): boolean {
  const path = urlPath.split("?")[0]!;
  return path.startsWith("/api/") || path === "/health" || path === mcpPath;
}`;
const WRANGLER = `{
  // "/commented/*" is not in the list.
  "assets": { "run_worker_first": ["/api/*", "/health", "/__scheduled", "/mcp"], },
}`;
const APP_CONFIG = `export const appConfig = defineConfig({ app: { name: "Groot" } });`;

const problems = (changed: Partial<Parameters<typeof serverRouteProblems>[0]> = {}) =>
  serverRouteProblems({ routes: ROUTES, wrangler: WRANGLER, appConfig: APP_CONFIG, ...changed });

describe("server routes guard", () => {
  it("passes when both lists send the same paths to the app", () => {
    expect(problems()).toEqual([]);
  });

  it("fails a path added to isServerRoute only", () => {
    const routes = ROUTES.replace("return ", 'return path.startsWith("/webhooks/") || ');
    expect(problems({ routes })).toEqual([
      expect.stringContaining('Add "/webhooks/*" to assets.run_worker_first in wrangler.jsonc'),
    ]);
  });

  it("fails a path added to run_worker_first only", () => {
    const wrangler = WRANGLER.replace('"/health"', '"/health", "/webhooks/*"');
    expect(problems({ wrangler })).toEqual([
      expect.stringContaining("Add /webhooks/* to isServerRoute"),
    ]);
  });

  it("reads the MCP path from the app config, which the server passes in", () => {
    const appConfig = `export const appConfig = defineConfig({ mcp: { path: "/ai/mcp" } });`;
    expect(problems({ appConfig })).toEqual([
      expect.stringContaining('Add "/ai/mcp" to assets.run_worker_first'),
      expect.stringContaining("Add /mcp to isServerRoute"),
    ]);
    expect(problems({ appConfig, wrangler: WRANGLER.replace('"/mcp"', '"/ai/mcp"') })).toEqual([]);
  });

  it("fails an MCP path that is not a literal, whichever path wrangler.jsonc lists", () => {
    for (const mcp of ["mcp: { path: MCP_PATH }", "mcp: { path }", "mcp: { ...shared }", "mcp"]) {
      const appConfig = `const MCP_PATH = "/ai/mcp";\nexport const appConfig = defineConfig({ ${mcp} });`;
      for (const wrangler of [WRANGLER, WRANGLER.replace('"/mcp"', '"/ai/mcp"')]) {
        expect(problems({ appConfig, wrangler })).toEqual([
          expect.stringContaining("Write it as a string literal"),
        ]);
      }
    }
  });

  it("keeps the default MCP path when the app config sets other mcp options", () => {
    const appConfig = `export const appConfig = defineConfig({ mcp: { legacyClients: false } });`;
    expect(problems({ appConfig })).toEqual([]);
  });

  it("fails a condition it cannot compare instead of skipping it", () => {
    const routes = ROUTES.replace("return ", "return /^\\/v\\d/.test(path) || ");
    expect(problems({ routes })).toEqual([expect.stringContaining("cannot mirror")]);
  });

  it("passes a Worker that answers every request", () => {
    for (const assets of ['{ "run_worker_first": true }', '{ "run_worker_first": ["/*"] }']) {
      expect(problems({ wrangler: `{ "assets": ${assets} }` })).toEqual([]);
    }
    expect(problems({ wrangler: "{}" })).toEqual([]);
  });

  it("has nothing to compare in a project without wrangler.jsonc or isServerRoute", () => {
    expect(problems({ wrangler: "" })).toBeUndefined();
    expect(problems({ routes: "export {};" })).toBeUndefined();
  });
});
