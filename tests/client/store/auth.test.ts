/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ApiError, apiClient } from "@groot/shell/lib/api";
import { loginErrorDescription, selectAuthStatus, useAuthStore } from "@groot/shell/store/auth";

const USER = { id: 1, email: "demo@example.com", name: "Demo" };

type Route = { status: number; body?: unknown };

/** Answer each `/api/v1/<path>` from `routes`; anything else is a 404. */
function serve(routes: Record<string, Route | (() => Route | Promise<Route>)>) {
  vi.stubGlobal("fetch", async (url: string) => {
    const entry = routes[url.replace("/api/v1", "")];
    const route = typeof entry === "function" ? await entry() : entry;
    if (!route) return new Response(null, { status: 404 });
    return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
      status: route.status,
    });
  });
}

const ok = (data: unknown): Route => ({ status: 200, body: { success: true, data } });
const unauthorized: Route = {
  status: 401,
  body: { success: false, error: { code: "UNAUTHORIZED", message: "Invalid credentials" } },
};
const sessionInvalid: Route = {
  status: 401,
  body: { success: false, error: { code: "SESSION_INVALID", message: "Invalid or expired token" } },
};

beforeEach(() => {
  useAuthStore.setState({ user: null, isAuthenticated: false, hasCheckedAuth: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("session", () => {
  it("shares one /auth/me request between checks made at the same time", async () => {
    let calls = 0;
    serve({
      "/auth/me": () => {
        calls += 1;
        return ok(USER);
      },
    });
    await Promise.all([
      useAuthStore.getState().checkAuth(),
      useAuthStore.getState().checkAuth(),
      useAuthStore.getState().checkAuth(),
    ]);
    expect(calls).toBe(1);
    expect(useAuthStore.getState()).toMatchObject({ user: USER, hasCheckedAuth: true });

    await useAuthStore.getState().checkAuth();
    expect(calls).toBe(2);
  });

  it("signs in with a password and starts a new generation", async () => {
    serve({ "/auth/login": ok({ token: "t", user: USER }) });
    const generation = useAuthStore.getState().generation;
    await expect(useAuthStore.getState().login(USER.email, "secret")).resolves.toEqual(USER);
    expect(useAuthStore.getState()).toMatchObject({ user: USER, isAuthenticated: true });
    expect(useAuthStore.getState().generation).toBe(generation + 1);
  });

  it("signs in as the account first-run setup creates", async () => {
    serve({
      "/auth/setup": { status: 201, body: { success: true, data: { token: "t", user: USER } } },
    });
    await expect(
      useAuthStore.getState().setup({ email: USER.email, password: "secret" }),
    ).resolves.toEqual(USER);
    expect(useAuthStore.getState()).toMatchObject({ user: USER, isAuthenticated: true });
  });

  it("words a rejected password as wrong credentials", async () => {
    serve({ "/auth/login": unauthorized });
    const error = await useAuthStore
      .getState()
      .login(USER.email, "wrong")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(loginErrorDescription(error, "fallback")).toBe("Invalid email or password.");
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("words network failures and other server errors", () => {
    expect(loginErrorDescription(new TypeError("Failed to fetch"), "fallback")).toMatch(
      /Could not reach the server/,
    );
    const limited = new ApiError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
      url: "/auth/login",
      fromServer: true,
    });
    expect(loginErrorDescription(limited, "fallback")).toBe("Too many requests");
    const gateway = new ApiError({
      status: 502,
      code: "HTTP_502",
      message: "Bad Gateway",
      url: "/auth/login",
    });
    expect(loginErrorDescription(gateway, "fallback")).toBe("fallback");
    expect(loginErrorDescription(undefined, "fallback")).toBe("fallback");
  });

  it("resolves the session from the cookie on load", async () => {
    serve({ "/auth/me": ok(USER) });
    await useAuthStore.getState().checkAuth();
    expect(useAuthStore.getState()).toMatchObject({ user: USER, hasCheckedAuth: true });

    serve({ "/auth/me": sessionInvalid });
    await useAuthStore.getState().checkAuth();
    expect(useAuthStore.getState()).toMatchObject({ user: null, hasCheckedAuth: true });
  });

  it("keeps a signed-in session when another sign-in fails", async () => {
    serve({ "/auth/login": ok({ token: "t", user: USER }) });
    await useAuthStore.getState().login(USER.email, "secret");
    const generation = useAuthStore.getState().generation;
    serve({ "/auth/login": unauthorized });
    await expect(useAuthStore.getState().login(USER.email, "wrong")).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(useAuthStore.getState()).toMatchObject({
      user: USER,
      isAuthenticated: true,
      generation,
    });
  });

  it("lets a sign-in during the load check win over the check's stale answer", async () => {
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    serve({
      "/auth/me": async () => {
        await held;
        return sessionInvalid;
      },
      "/auth/login": ok({ token: "t", user: USER }),
    });
    const check = useAuthStore.getState().checkAuth();
    await useAuthStore.getState().login(USER.email, "secret");
    answer();
    await check;
    expect(selectAuthStatus(useAuthStore.getState())).toEqual({ status: "signedIn", user: USER });
  });

  it("reads as unknown, then signed out or signed in", async () => {
    expect(selectAuthStatus(useAuthStore.getState())).toEqual({ status: "unknown" });
    serve({ "/auth/me": sessionInvalid });
    await useAuthStore.getState().checkAuth();
    expect(selectAuthStatus(useAuthStore.getState())).toEqual({ status: "signedOut" });
    serve({ "/auth/login": ok({ token: "t", user: USER }) });
    await useAuthStore.getState().login(USER.email, "secret");
    expect(selectAuthStatus(useAuthStore.getState())).toEqual({ status: "signedIn", user: USER });
  });

  it("still signs out locally when the server call fails, but reports it", async () => {
    serve({ "/auth/login": ok({ token: "t", user: USER }) });
    await useAuthStore.getState().login(USER.email, "secret");
    serve({ "/auth/logout": { status: 500 } });
    await expect(useAuthStore.getState().logout()).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore.getState()).toMatchObject({ user: null, isAuthenticated: false });
  });

  it("clears the session when the session guard rejects a request made in it", async () => {
    serve({ "/auth/login": ok({ token: "t", user: USER }), "/todos": sessionInvalid });
    await useAuthStore.getState().login(USER.email, "secret");
    await expect(apiClient.get("/todos")).rejects.toMatchObject({ status: 401 });
    expect(useAuthStore.getState()).toMatchObject({ user: null, isAuthenticated: false });
  });

  it("keeps the session when a step-up refuses the password (#164)", async () => {
    serve({ "/auth/login": ok({ token: "t", user: USER }), "/vault/step-up": unauthorized });
    await useAuthStore.getState().login(USER.email, "secret");
    await expect(apiClient.post("/vault/step-up", { password: "nope" })).rejects.toMatchObject({
      status: 401,
      message: "Invalid credentials",
    });
    expect(useAuthStore.getState()).toMatchObject({ user: USER, isAuthenticated: true });
  });

  it("ignores a 401 for a request sent before the current session began", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    serve({
      "/auth/login": ok({ token: "t", user: USER }),
      "/todos": async () => {
        await held;
        return sessionInvalid;
      },
    });
    const stale = apiClient.get("/todos").catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await useAuthStore.getState().login(USER.email, "secret");
    release();
    await stale;
    expect(useAuthStore.getState()).toMatchObject({ user: USER, isAuthenticated: true });
  });
});
