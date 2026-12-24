import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { expect, it } from "vite-plus/test";
import { createApp } from "@groot/core/app";
import { createUser } from "@groot/core/auth/auth.service";
import { listedFeatures } from "@groot/core/feature";
import { issueSession } from "@groot/core/session/token";
import { memoryStorage } from "@groot/core/storage/memory";
import { startWebApp } from "../../../apps/web/src/server/app";
import { openDatabase } from "../../../apps/web/src/server/db/node";

/**
 * `createApp()` fails the boot for a feature the app loads but does not list.
 * It cannot know about one in a file the app never imports, so this test loads
 * every file under `apps/web/src` that defines a feature or MCP tools.
 */
it("the app lists every feature and tool set that its source defines", async () => {
  const root = path.resolve("apps/web/src");
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((file) => path.join(root, file))
    .filter(
      (file) =>
        file.endsWith(".ts") && /\bdefine(Feature|Tools)\b/.test(readFileSync(file, "utf8")),
    );

  for (const file of files) await import(file);
  expect(() => createApp()).not.toThrow();
});

it("every route of a feature refuses the callers that its access keeps out", async () => {
  const app = startWebApp({
    env: { ...process.env, NODE_ENV: "test", DATABASE_URL: ":memory:", LOG_LEVEL: "silent" },
    db: openDatabase(":memory:"),
    storage: memoryStorage(),
  });
  const member = await createUser({ email: "member@example.com", password: "correct horse" });
  const { token } = await issueSession(member);

  const ask = async (method: string, url: string, headers?: HeadersInit) => {
    const response = await app.request(url, { method, headers });
    return { status: response.status, body: await response.text() };
  };

  for (const { access, mount } of listedFeatures()) {
    if (access === "public" || !mount) continue;
    const { routes } = new Hono().route(mount.path, mount.routes);
    for (const { method: verb, path: route } of routes) {
      if (route.endsWith("*")) continue;
      const method = verb === "ALL" ? "POST" : verb;
      const url = route.replace(/:\w+(\{.*?\})?/g, "1");
      expect(await ask(method, url), `${method} ${url}`).toMatchObject({
        status: 401,
        body: expect.stringContaining("SESSION_INVALID"),
      });
      if (access !== "admin") continue;
      const asMember = await ask(method, url, { authorization: `Bearer ${token}` });
      expect(asMember.status, `${method} ${url}`).toBe(403);
    }
  }
});
