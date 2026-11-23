import { describe, expect, it } from "vite-plus/test";
import { Hono } from "hono";
import { createApp } from "@groot/core/app";
import { db, users } from "@groot/core/database";
import { Boom } from "@groot/core/errors";
import { loadEnv } from "@groot/core/env";
import type { AppEnv } from "@groot/core/types";
import { ok } from "@groot/core/utils/api-response.utils";
import { parseBody } from "@groot/core/utils/controller.utils";
import { z } from "zod";
import { api } from "../helpers";

function buildApp(readiness?: () => string | undefined) {
  return createApp({
    readiness,
    routes(app) {
      const r = new Hono<AppEnv>();
      r.get("/ok", (c) => ok(c, { hello: "world" }));
      r.get("/boom", () => {
        throw Boom.forbidden("nope");
      });
      r.get("/crash", () => {
        throw new Error("kaboom");
      });
      r.get("/duplicate", async (c) => {
        const row = { email: "dupe@example.com", password: "x" };
        await db.insert(users).values(row);
        await db.insert(users).values(row);
        return ok(c, {});
      });
      r.post("/validate", async (c) =>
        ok(c, await parseBody(c, z.object({ name: z.string().min(2) }))),
      );
      app.route("/api/v1/t", r);
    },
  });
}

describe("createApp", () => {
  it("serves health and readiness", async () => {
    const app = buildApp();
    const health = await api(app, "/health");
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({ status: "ok" });
    expect((await api(app, "/ready")).body).toEqual({ ready: true });
  });

  it("reports a readiness reason with 503", async () => {
    let ready = false;
    const app = buildApp(() => (ready ? undefined : "warming up"));
    expect(await api(app, "/ready")).toMatchObject({
      status: 503,
      body: { ready: false, reason: "warming up" },
    });
    expect((await api(app, "/health")).body).toMatchObject({
      status: "not_ready",
      reason: "warming up",
    });
    ready = true;
    expect((await api(app, "/ready")).status).toBe(200);
  });

  it("wraps data in the success envelope and tags the request id", async () => {
    const response = await api(buildApp(), "/api/v1/t/ok", {
      headers: { "x-request-id": "abc-123" },
    });
    expect(response.body).toEqual({ success: true, data: { hello: "world" } });
    expect(response.headers.get("x-request-id")).toBe("abc-123");
  });

  it("replaces a request id that is not a plain short token", async () => {
    // The id goes into logs and straight back as a response header, so a
    // client must not be able to plant ANSI escapes, another request's id, or
    // an unbounded string through it. (A line break cannot be sent at all: the
    // Fetch API refuses such a header value.)
    for (const supplied of [
      "req-1\u001b[31mred",
      "req-1\u0007",
      "a".repeat(200),
      "../admin",
      "id with spaces",
    ]) {
      const response = await api(buildApp(), "/api/v1/t/ok", {
        headers: { "x-request-id": supplied },
      });
      const echoed = response.headers.get("x-request-id");
      expect(echoed).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
      expect(echoed).not.toBe(supplied);
    }
  });

  it("formats HttpErrors, validation errors, 404s and crashes consistently", async () => {
    const app = buildApp();
    expect(await api(app, "/api/v1/t/boom")).toMatchObject({
      status: 403,
      body: { success: false, error: { code: "FORBIDDEN", message: "nope" } },
    });
    const invalid = await api(app, "/api/v1/t/validate", { method: "POST", json: { name: "x" } });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: { name: [expect.any(String)] },
    });
    const badJson = await api(app, "/api/v1/t/validate", {
      method: "POST",
      body: "{nope",
      headers: { "content-type": "application/json" },
    });
    expect(badJson.status).toBe(400);
    expect(await api(app, "/api/v1/missing")).toMatchObject({
      status: 404,
      body: { error: { code: "NOT_FOUND" } },
    });
    const crash = await api(app, "/api/v1/t/crash");
    expect(crash.status).toBe(500);
    expect(crash.body.error?.code).toBe("INTERNAL_ERROR");
  });

  describe("what a crash tells the client", () => {
    const app = buildApp();
    const crash = () =>
      api<{ error: { message: string; details?: unknown } }>(app, "/api/v1/t/crash");

    it("hides the message and stack unless NODE_ENV is explicitly development", async () => {
      // Unset defaults to development, but an operator who merely forgot the
      // variable did not ask for stack traces to be sent to the internet.
      const production = {
        NODE_ENV: "production",
        JWT_SECRET_KEY: "x".repeat(40),
        ADMIN_AUTH_KEY: "a-strong-admin-key-with-enough-entropy",
        ORIGIN: "https://app.example.com",
        RP_ID: "app.example.com",
      };
      try {
        for (const source of [{}, production, { NODE_ENV: "test" }]) {
          loadEnv(source);
          const res = await crash();
          expect(res.body.error?.message).toBe("An unexpected error occurred");
          expect(res.body.error?.details).toBeUndefined();
          expect(JSON.stringify(res.body)).not.toContain("kaboom");
        }
      } finally {
        loadEnv({ NODE_ENV: "test" });
      }
    });

    it("shows the message and stack in development", async () => {
      loadEnv({ NODE_ENV: "development" });
      try {
        const res = await crash();
        expect(res.body.error?.message).toBe("kaboom");
        expect(res.body.error?.details).toMatchObject({ stack: expect.stringContaining("kaboom") });
      } finally {
        loadEnv({ NODE_ENV: "test" });
      }
    });
  });

  it("maps UNIQUE violations to a 409 conflict envelope", async () => {
    const app = buildApp();
    const duplicate = await api(app, "/api/v1/t/duplicate");
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatchObject({
      code: "CONFLICT",
      message: "A record with this email already exists",
    });
  });

  it("limits JSON bodies on API routes", async () => {
    const response = await api(buildApp(), "/api/v1/t/validate", {
      method: "POST",
      json: { name: "x".repeat(2 * 1024 * 1024) },
    });
    expect(response.status).toBe(413);
  });
});
