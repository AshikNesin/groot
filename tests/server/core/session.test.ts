import { describe, expect, it } from "vite-plus/test";
import { verifySessionToken } from "@groot/core/session";
import { sessionLifetimeMs, signSessionToken } from "@groot/core/session/token";
import { Boom } from "@groot/core/errors";

describe("session token", () => {
  it("round-trips the user claims and the token generation", async () => {
    const token = await signSessionToken({ userId: 7, email: "a@b.c", tokenVersion: 3 });
    expect(await verifySessionToken(token)).toEqual({ userId: 7, email: "a@b.c", tokenVersion: 3 });
  });

  it("stamps a token minted without a generation as generation 0", async () => {
    // So it is never mistaken for a token from before the claim existed: that
    // one decodes with no `tokenVersion` at all, and is also generation 0.
    const token = await signSessionToken({ userId: 7, email: "a@b.c" });
    expect(await verifySessionToken(token)).toEqual({ userId: 7, email: "a@b.c", tokenVersion: 0 });
  });

  it("rejects tampered or garbage tokens with the SESSION_INVALID 401", async () => {
    const token = await signSessionToken({ userId: 7, email: "a@b.c" });
    const tampered = `${token.slice(0, -2)}xx`;
    for (const bad of [tampered, "not-a-token", ""]) {
      const error = await verifySessionToken(bad).catch((e: unknown) => e);
      expect(Boom.isHttpError(error) && [error.statusCode, error.code]).toEqual([
        401,
        "SESSION_INVALID",
      ]);
    }
  });

  it("derives the cookie lifetime from config", () => {
    expect(sessionLifetimeMs()).toBe(30 * 24 * 60 * 60 * 1000);
  });
});
