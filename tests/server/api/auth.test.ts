import { pbkdf2Sync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { authenticate, createUser } from "@groot/core/auth/auth.service";
import { setConfig } from "@groot/core/config";
import { db, users } from "@groot/core/database";
import { peerClientAddress } from "@groot/core/utils/client-ip";
import { needsRehash } from "@groot/core/utils/password.utils";
import { adminHeaders, api, signIn } from "./client";
import { createTestApp } from "./kit-app";

const app = createTestApp();

/** A stored hash of `password` made with an older iteration count. */
function oldHash(password: string): string {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, 1_000, 32, "sha256");
  return `pbkdf2-sha256$1000$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

describe("auth API", () => {
  it("logs in with a cookie and a bearer token", async () => {
    const { token, cookie, email } = await signIn(app);
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/);
    const me = await api<{ email: string }>(app, "/api/v1/auth/me", { token });
    expect(me.status).toBe(200);
    expect(me.body.data?.email).toBe(email);
    const viaCookie = await api(app, "/api/v1/auth/me", {
      headers: { cookie: cookie!.split(";")[0]! },
    });
    expect(viaCookie.status).toBe(200);
  });

  it("sends an account's public fields from /auth/me, and no other", async () => {
    const { token } = await signIn(app);
    const me = await api<object>(app, "/api/v1/auth/me", { token });
    expect(Object.keys(me.body.data!).toSorted()).toEqual([
      "createdAt",
      "email",
      "id",
      "isAdmin",
      "name",
    ]);
  });

  it("upgrades a hash made with an older iteration count on the next login", async () => {
    const { user, email, password } = await signIn(app);
    const old = oldHash(password);
    await db.update(users).set({ password: old }).where(eq(users.id, user.id));

    const login = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email, password },
    });
    expect(login.status).toBe(200);

    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row!.password).not.toBe(old);
    expect(needsRehash(row!.password)).toBe(false);
  });

  it("keeps a password changed while a login re-hashes the old one", async () => {
    const { user, email, password } = await signIn(app);
    const setPassword = (next: string) =>
      db
        .update(users)
        .set({ password: oldHash(next) })
        .where(eq(users.id, user.id));
    await setPassword(password);

    // The login has read the old hash and is busy with PBKDF2 when the change lands.
    await Promise.all([authenticate({ email, password }), setPassword("a new password")]);

    expect(await authenticate({ email, password: "a new password" })).toMatchObject({ email });
    await expect(authenticate({ email, password })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects wrong credentials and missing tokens", async () => {
    const { email } = await signIn(app);
    const bad = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email, password: "wrong-password" },
    });
    expect(bad.status).toBe(401);
    const unknown = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email: "nobody@example.com", password: "whatever-1" },
    });
    expect(unknown.status).toBe(401);
    const short = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email, password: "abc" },
    });
    expect(short.status).toBe(401);
    expect(short.body.error?.code).toBe("UNAUTHORIZED");
    expect((await api(app, "/api/v1/auth/me")).status).toBe(401);
    expect((await api(app, "/api/v1/auth/me", { token: "garbage" })).status).toBe(401);
    expect((await api(app, "/api/v1/storage")).status).toBe(401);
  });

  it("codes only the session guard's 401 as SESSION_INVALID", async () => {
    const { email, token } = await signIn(app);
    const tampered = `${token.slice(0, -2)}xx`;
    for (const rejected of [
      await api(app, "/api/v1/auth/me"),
      await api(app, "/api/v1/auth/me", { token: tampered }),
      await api(app, "/api/v1/bots", { token: "garbage" }),
    ]) {
      expect(rejected.status).toBe(401);
      expect(rejected.body.error?.code).toBe("SESSION_INVALID");
    }

    const wrongPassword = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email, password: "wrong-password" },
    });
    const noAdminKey = await api(app, "/api/v1/auth/users", { token });
    for (const refused of [wrongPassword, noAdminKey]) {
      expect(refused.status).toBe(401);
      expect(refused.body.error?.code).toBe("UNAUTHORIZED");
    }
  });

  it("refuses a valid token whose account is gone", async () => {
    const { token, user } = await signIn(app);
    await db.delete(users).where(eq(users.id, user.id));
    const gone = await api(app, "/api/v1/auth/me", { token });
    expect(gone.status).toBe(401);
    expect(gone.body.error?.code).toBe("SESSION_INVALID");
  });

  it("validates the login payload", async () => {
    const response = await api(app, "/api/v1/auth/login", {
      method: "POST",
      json: { email: "nope", password: "x" },
    });
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe("VALIDATION_ERROR");
  });

  it("logs out by clearing the cookie, with the attributes it was set with", async () => {
    const { token, cookie } = await signIn(app);
    const response = await api(app, "/api/v1/auth/logout", { method: "POST", token });
    expect(response.status).toBe(200);
    const cleared = cookie!.replace(token, "").replace(/Max-Age=\d+/, "Max-Age=0");
    expect(response.headers.get("set-cookie")).toBe(cleared);
  });

  it("guards user management behind the admin key", async () => {
    const payload = { email: "new@example.com", password: "long-enough-pw", name: "New" };
    expect((await api(app, "/api/v1/auth/users", { method: "POST", json: payload })).status).toBe(
      401,
    );
    expect(
      (
        await api(app, "/api/v1/auth/users", {
          method: "POST",
          json: payload,
          headers: { "x-admin-auth-key": "wrong" },
        })
      ).status,
    ).toBe(403);

    const created = await api<{ id: number; email: string }>(app, "/api/v1/auth/users", {
      method: "POST",
      json: payload,
      headers: adminHeaders(),
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ email: "new@example.com", name: "New" });
    expect(created.body.data).not.toHaveProperty("password");

    const duplicate = await api(app, "/api/v1/auth/users", {
      method: "POST",
      json: payload,
      headers: adminHeaders(),
    });
    expect(duplicate.status).toBe(409);

    const list = await api<Array<{ email: string }>>(app, "/api/v1/auth/users", {
      headers: adminHeaders(),
    });
    expect(list.body.data?.some((u) => u.email === "new@example.com")).toBe(true);
  });

  it("words the refusal when two calls race to create one account", async () => {
    const create = () => createUser({ email: "twice@example.com", password: "long-enough-pw" });
    const results = await Promise.allSettled([create(), create()]);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { statusCode: 409, message: "User with this email already exists" },
    });
  });

  it("rate-limits admin key guesses, so a weak key cannot be brute-forced", async () => {
    // Its own app: rate-limit counters live for the app's lifetime.
    const guarded = createTestApp({
      clientAddress: (c) => c.req.header("x-test-peer") ?? "unknown",
    });
    setConfig({ rateLimits: { admin: { windowMs: 60_000, max: 3 } } });
    const guess = () =>
      api(guarded, "/api/v1/auth/users", {
        headers: { "x-admin-auth-key": "wrong", "x-test-peer": "203.0.113.9" },
      });

    for (let i = 0; i < 3; i++) expect((await guess()).status).toBe(403);

    const fourth = await guess();
    expect(fourth.status).toBe(429);
    expect(fourth.body.error?.code).toBe("RATE_LIMIT_EXCEEDED");
    // The right key is refused too once the budget is spent...
    expect(
      (
        await api(guarded, "/api/v1/auth/users", {
          headers: { ...adminHeaders(), "x-test-peer": "203.0.113.9" },
        })
      ).status,
    ).toBe(429);
    // ...and another address still gets its own attempts.
    expect(
      (
        await api(guarded, "/api/v1/auth/users", {
          headers: { ...adminHeaders(), "x-test-peer": "203.0.113.10" },
        })
      ).status,
    ).toBe(200);
    setConfig();
  });

  it.each([
    { route: "POST /auth/setup", limit: "auth", refused: 400 },
    { route: "POST /auth/users", limit: "admin", refused: 403 },
  ])("limits $route, before it reads the request", async ({ route, limit, refused }) => {
    setConfig({ rateLimits: { [limit]: { windowMs: 60_000, max: 2 } } });
    onTestFinished(() => void setConfig());
    const [method, path] = route.split(" ");
    const limited = createTestApp();
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      const response = await api(limited, `/api/v1${path}`, {
        method,
        json: {},
        headers: { "x-admin-auth-key": "wrong" },
      });
      statuses.push(response.status);
    }
    expect(statuses).toEqual([refused, refused, 429]);
  });

  it("limits sign-in attempts from a client that rotates addresses inside one IPv6 /64", async () => {
    const limited = createTestApp({
      clientAddress: peerClientAddress((c) => c.req.header("x-test-peer")),
    });
    // A user exists, so every attempt is a wrong password: a child whose first
    // sign-in creates the owner (on an empty users table) answers 401 here too.
    await signIn(app);
    const statuses: number[] = [];
    for (let i = 1; i <= 25; i++) {
      const response = await api(limited, "/api/v1/auth/login", {
        method: "POST",
        headers: { "x-test-peer": `2001:db8:5:6::${i.toString(16)}` },
        json: { email: "nobody@example.com", password: "wrong-password" },
      });
      statuses.push(response.status);
    }
    expect(statuses).toEqual([...Array<number>(20).fill(401), ...Array<number>(5).fill(429)]);
  });
});
