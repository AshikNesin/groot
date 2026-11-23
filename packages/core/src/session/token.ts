import { SignJWT, jwtVerify } from "jose";
import ms from "ms";
import { env } from "../env";
import { config } from "../config";
import { utf8Encode } from "../utils/encoding.utils";
import { eq } from "drizzle-orm";
import { db, users } from "../database";
import type { SessionUser, SignInResponse } from "../auth/auth.schema";
import type { SessionClaims } from "../types";

/**
 * The session token: an HS256 JWT carrying `{ userId, email, tokenVersion }`,
 * signed with `JWT_SECRET_KEY` and valid for `config.auth.jwtExpiresIn`. The
 * version is the account's `tokenVersion` when the token was minted; logout
 * bumps that, and the guard in `./index.ts` refuses a token left behind. No
 * error policy lives here; the guard decides what a bad token means.
 */

const ALGORITHM = "HS256";

function secret(): Uint8Array {
  return utf8Encode(env.JWT_SECRET_KEY);
}

/** The `tokenVersion` a token was minted with. One minted before the claim existed is generation 0. */
export function tokenVersionOf(claims: SessionClaims): number {
  return claims.tokenVersion ?? 0;
}

/** Token (and cookie) lifetime in milliseconds, from `config.auth.jwtExpiresIn` (e.g. "30d"). */
export function sessionLifetimeMs(): number {
  const parsed = ms(config.auth.jwtExpiresIn as ms.StringValue);
  if (typeof parsed !== "number" || Number.isNaN(parsed)) {
    throw new Error(`Invalid auth.jwtExpiresIn: ${config.auth.jwtExpiresIn}`);
  }
  return parsed;
}

export async function signSessionToken(user: SessionClaims): Promise<string> {
  return new SignJWT({
    userId: user.userId,
    email: user.email,
    // Always written, so a token minted now is never taken for a generation-0 one.
    tokenVersion: tokenVersionOf(user),
  })
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt()
    .setExpirationTime(config.auth.jwtExpiresIn)
    .sign(secret());
}

/**
 * The sign-in response body for `account`, which may be any user record: a
 * fresh token and the user in the one `SessionUser` shape, nothing more.
 *
 * The token is minted for the account's current generation, read from its
 * row. Every sign-in goes through here, so none can hand out a token that
 * logout has already superseded. The generation goes into the token and
 * nowhere else: it is not part of the response.
 */
export async function issueSession({
  id,
  email,
  name,
  isAdmin,
}: SessionUser): Promise<SignInResponse> {
  const [row] = await db
    .select({ tokenVersion: users.tokenVersion })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  // The token carries the account's identity and token generation only;
  // `isAdmin` rides in the response and is re-read from the row on every request.
  const token = await signSessionToken({ userId: id, email, tokenVersion: row?.tokenVersion ?? 0 });
  return { token, user: { id, email, name, isAdmin } };
}

/** The claims of a valid, unexpired token; null for anything else. */
export async function decodeSessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: [ALGORITHM] });
    if (typeof payload.userId !== "number" || typeof payload.email !== "string") return null;
    if (payload.tokenVersion !== undefined && typeof payload.tokenVersion !== "number") return null;
    return { userId: payload.userId, email: payload.email, tokenVersion: payload.tokenVersion };
  } catch {
    return null;
  }
}
