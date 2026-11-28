import { eq, sql } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { Boom, ErrorCode, type HttpError } from "../errors";
import { db, users } from "../database";
import { findUserById } from "../auth/auth.service";
import type { SessionUser, SignInResponse } from "../auth/auth.schema";
import type { AppContext, AppEnv, SessionClaims } from "../types";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "./cookie";
import { decodeSessionToken, issueSession, tokenVersionOf } from "./token";

/**
 * The server session, start to end. A sign-in path (password, first-run setup,
 * passkey) proves who the user is and calls `startSession` once; protected
 * routes run `requireSession`; logout calls `endSession`. The token is a JWT
 * carried in the httpOnly `token` cookie for browsers and returned in the body
 * for clients that send `Authorization: Bearer`.
 */

/**
 * The guard's 401, coded `SESSION_INVALID`: the client signs the owner out on
 * it. Module-private so nothing else can throw it; a wrong password or an
 * unknown passkey is a plain `Boom.unauthorized`.
 */
function sessionInvalid(message: string): HttpError {
  return Boom.unauthorized(message, undefined, ErrorCode.SESSION_INVALID.code);
}

/**
 * True for the guard's own 401: the normal signed-out state (every signed-out
 * page load asks `/auth/me`), which the error handler logs at debug.
 */
export function isSessionInvalid(error: HttpError): boolean {
  return error.code === ErrorCode.SESSION_INVALID.code;
}

/**
 * Sign `account` in: mint its token, set the session cookie, and return the
 * response body every sign-in route sends, `{ token, user }`. `account` may be
 * any user record; `user` is always exactly the `SessionUser` fields.
 */
export async function startSession(c: AppContext, account: SessionUser): Promise<SignInResponse> {
  const body = await issueSession(account);
  setSessionCookie(c, body.token);
  return body;
}

/**
 * Sign out: clear the session cookie, and end every session of the account.
 * Bumping `tokenVersion` invalidates each of its outstanding tokens, on every
 * device. A stateless JWT cannot be revoked on its own, and the token that
 * matters most is a stolen one, which its owner cannot name.
 */
export async function endSession(c: AppContext): Promise<void> {
  clearSessionCookie(c);
  const { userId } = c.get("user") ?? {};
  if (userId === undefined) return;
  await db
    .update(users)
    .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
    .where(eq(users.id, userId));
}

/** The claims of a valid session token; throws the `SESSION_INVALID` 401 otherwise. */
export async function verifySessionToken(token: string): Promise<SessionClaims> {
  const claims = await decodeSessionToken(token);
  if (!claims) throw sessionInvalid("Invalid or expired token");
  return claims;
}

/**
 * The session guard: requires a valid token (cookie, else bearer) for an
 * account that still exists, minted for the account's current generation of
 * tokens, and sets `c.get("user")`.
 */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const token = readSessionToken(c);
  if (!token) throw sessionInvalid("No token provided");
  const claims = await verifySessionToken(token);
  const account = await findUserById(claims.userId);
  if (!account) throw sessionInvalid("Account no longer exists");
  if (tokenVersionOf(claims) !== account.tokenVersion) {
    throw sessionInvalid("Session ended: sign in again");
  }
  // `isAdmin` comes from the row, not the token: a session lasts as long as
  // the token does, and promoting or demoting an account must not wait for it.
  c.set("user", { userId: account.id, email: account.email, isAdmin: account.isAdmin });
  await next();
});

/**
 * The admin guard, for an admin-only surface (the jobs dashboard's API).
 * `requireSession` must run first: this reads the account it looked up, so a
 * session that is merely signed in answers `403`, and one that was demoted
 * since it signed in is refused too.
 */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get("user")) throw sessionInvalid("No token provided");
  if (!c.get("user")!.isAdmin) throw Boom.forbidden("Admin access required");
  await next();
});
