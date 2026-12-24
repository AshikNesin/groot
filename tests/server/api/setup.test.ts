import { beforeEach, describe, expect, it } from "vite-plus/test";
import { createUser, setupFirstUser } from "@groot/core/auth/auth.service";
import { db, users } from "@groot/core/database";
import { api } from "./client";
import { createTestApp } from "./kit-app";

const app = createTestApp();
const payload = { email: "owner@example.com", password: "long-enough-pw", name: "Owner" };

beforeEach(async () => {
  await db.delete(users);
});

describe("first-run setup", () => {
  it("inserts one account when several setups race", async () => {
    const emails = [payload.email, payload.email, "intruder@example.com"];
    const results = await Promise.allSettled(
      emails.map((email) => setupFirstUser({ ...payload, email })),
    );
    expect(results.filter((r) => r.status === "rejected")).toMatchObject([
      { reason: { statusCode: 403 } },
      { reason: { statusCode: 403 } },
    ]);

    // SQLite never reuses these ids, so a loser that was inserted and then
    // deleted would leave a gap.
    const [winner] = await db.select().from(users);
    const next = await createUser({ ...payload, email: "next@example.com" });
    expect(next.id).toBe(winner!.id + 1);
  });

  it("creates the first user, signs it in, then closes", async () => {
    const before = await api<{ needsSetup: boolean }>(app, "/api/v1/auth/setup");
    expect(before.body.data).toEqual({ needsSetup: true });

    const invalid = await api(app, "/api/v1/auth/setup", {
      method: "POST",
      json: { email: "nope", password: "x" },
    });
    expect(invalid.status).toBe(400);

    const created = await api<{ token: string; user: { email: string } }>(
      app,
      "/api/v1/auth/setup",
      { method: "POST", json: payload },
    );
    expect(created.status).toBe(201);
    expect(created.body.data?.user).toMatchObject({ email: payload.email, name: "Owner" });
    expect(created.headers.get("set-cookie")).toMatch(/^token=/);

    const me = await api<{ email: string; isAdmin: boolean }>(app, "/api/v1/auth/me", {
      token: created.body.data!.token,
    });
    expect(me.body.data?.email).toBe(payload.email);
    // The first account is the admin: otherwise a fresh deploy would have no
    // one who can reach the admin-only pages such as the jobs dashboard.
    // (Not asked of the jobs API here: a child project may not mount it.)
    expect(me.body.data?.isAdmin).toBe(true);

    const after = await api<{ needsSetup: boolean }>(app, "/api/v1/auth/setup");
    expect(after.body.data).toEqual({ needsSetup: false });

    const again = await api(app, "/api/v1/auth/setup", {
      method: "POST",
      json: { ...payload, email: "intruder@example.com" },
    });
    expect(again.status).toBe(403);
    const login = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email: "intruder@example.com", password: payload.password },
    });
    expect(login.status).toBe(401);
  });
});
