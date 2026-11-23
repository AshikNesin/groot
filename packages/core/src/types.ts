import type { Context, MiddlewareHandler } from "hono";
import type { Logger } from "./logger";
import type { RateLimitStore } from "./rate-limit/store";
import type { ClientAddressResolver } from "./utils/client-ip";

/** The claims a session token carries: who the signed-in account is, and which generation of its tokens this is. */
export interface SessionClaims {
  userId: number;
  email: string;
  /**
   * The account's `tokenVersion` when the token was minted. Absent from a
   * token minted before logout revoked sessions; such a token is generation 0.
   */
  tokenVersion?: number;
}

/** The signed-in account on a request: the token's claims, plus its role read from its row. */
export interface AuthUser extends SessionClaims {
  /** Whether the account is an admin, read from its row on this request (see `users.isAdmin`). */
  isAdmin: boolean;
}

/**
 * Hono environment shared by every router in the app. `Bindings` is the
 * Workers `env` object (empty on Node); `Variables` are set per request.
 */
export type AppEnv = {
  Bindings: Record<string, unknown>;
  Variables: {
    user?: AuthUser;
    logger: Logger;
    requestId: string;
    /** Set by `createApp()` when the runtime supplies one; `clientIp(c)` reads it. */
    clientAddress?: ClientAddressResolver;
    /** Set by `createApp()`: this app's rate-limit counters. */
    rateLimitStore?: RateLimitStore;
  };
};

export type AppContext = Context<AppEnv>;
export type Middleware = MiddlewareHandler<AppEnv>;
