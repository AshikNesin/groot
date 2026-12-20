import { Hono } from "hono";
import { describe, expect, it } from "vite-plus/test";
import { Boom, ErrorCode, HttpError } from "@groot/core/errors";
import { createLogger, type LogRecord } from "@groot/core/logger";
import { errorHandler } from "@groot/core/middlewares/error-handler.middleware";
import type { AppEnv } from "@groot/core/types";

/** An app whose only route throws `error`, logging into `records`. */
function appThrowing(error: Error, records: LogRecord[]) {
  const app = new Hono<AppEnv>();
  app.use(async (c, next) => {
    c.set("logger", createLogger({}, { sink: (record) => records.push(record) }));
    await next();
  });
  app.get("/boom", () => {
    throw error;
  });
  app.onError(errorHandler);
  return app;
}

async function logged(error: Error) {
  const records: LogRecord[] = [];
  const res = await appThrowing(error, records).request("/boom");
  return { status: res.status, records };
}

describe("errorHandler logging", () => {
  it("logs the session guard's 401 at debug, without a stack", async () => {
    const { status, records } = await logged(
      Boom.unauthorized("No token provided", undefined, ErrorCode.SESSION_INVALID.code),
    );
    expect(status).toBe(401);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      level: "debug",
      msg: "Operational error: No token provided",
    });
    expect((records[0]!.error as Record<string, unknown>).stack).toBeUndefined();
  });

  it("logs other 4xx errors at warn, without a stack", async () => {
    const { status, records } = await logged(Boom.notFound("Item not found"));
    expect(status).toBe(404);
    expect(records[0]).toMatchObject({ level: "warn", msg: "Operational error: Item not found" });
    expect((records[0]!.error as Record<string, unknown>).stack).toBeUndefined();
  });

  it("logs system errors at error, with the stack", async () => {
    const { status, records } = await logged(new Error("kaboom"));
    expect(status).toBe(500);
    expect(records[0]).toMatchObject({ level: "error", msg: "System error: kaboom" });
    expect((records[0]!.error as Record<string, unknown>).stack).toContain("kaboom");
  });
});

describe("errorHandler status", () => {
  async function answered(error: Error) {
    const res = await appThrowing(error, []).request("/boom");
    return { status: res.status, body: (await res.json()) as { error: { message: string } } };
  }

  it("answers an upstream failure 424 with its reason, which Cloudflare passes through", async () => {
    const { status, body } = await answered(Boom.upstreamFailed("The mail provider is down."));
    expect(status).toBe(424);
    expect(body.error.message).toBe("The mail provider is down.");
  });

  it("never answers 502 or 504, which Cloudflare replaces with its own Bad gateway page", async () => {
    const badGateway = await answered(Boom.badGateway("Payments API refused"));
    expect(badGateway.status).toBe(424);
    expect(badGateway.body.error.message).toBe("Payments API refused");
    expect((await answered(new HttpError(504, "Search took too long"))).status).toBe(424);
  });
});
