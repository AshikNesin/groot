import { and, eq, sql } from "drizzle-orm";
import { db, users, type User } from "../database";
import { config } from "../config";
import { Boom } from "../errors";
import { issueSession } from "../session/token";
import { hashPassword, needsRehash, verifyPassword } from "../utils/password.utils";
import type { CreateUserDTO, LoginDTO, SignInResponse } from "./auth.schema";

export type PublicUser = Pick<User, "id" | "email" | "name" | "createdAt"> & { isAdmin: boolean };

/**
 * A well-formed hash that matches nothing, so login timing is identical for
 * unknown emails. Made at call time with the configured iteration count: a
 * constant would hash faster or slower than a real account's hash once a
 * deployment raises the count, and the difference would reveal which emails
 * exist.
 */
export function dummyHash(): string {
  return `pbkdf2-sha256$${config.auth.passwordIterations}$${"A".repeat(22)}$${"A".repeat(43)}`;
}

const publicColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  createdAt: users.createdAt,
  isAdmin: users.isAdmin,
};

/** The public columns of a user record: never the password hash. */
export function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    isAdmin: user.isAdmin,
  };
}

export async function findUserById(id: number): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user ?? null;
}

/**
 * Check an email and password: the account on a match, a plain 401 otherwise
 * (never `SESSION_INVALID`). The route signs it in with `startSession`.
 */
export async function authenticate(data: LoginDTO): Promise<PublicUser> {
  const user = await findUserByEmail(data.email);
  const isValid = await verifyPassword(data.password, user?.password ?? dummyHash());
  if (!user || !isValid) {
    throw Boom.unauthorized("Invalid email or password");
  }
  // Re-hash a PBKDF2 hash made with an older iteration count now that we hold
  // the password. (verifyPassword accepts only pbkdf2-sha256 hashes.) Only the
  // hash that was checked is replaced: a password changed meanwhile stays.
  if (needsRehash(user.password)) {
    await db
      .update(users)
      .set({ password: await hashPassword(data.password) })
      .where(and(eq(users.id, user.id), eq(users.password, user.password)));
  }
  return toPublicUser(user);
}

/**
 * @deprecated Use `authenticate`, then `startSession` from
 * `@groot/core/session`, which also sets the cookie.
 */
export async function login(data: LoginDTO): Promise<SignInResponse> {
  return issueSession(await authenticate(data));
}

/**
 * Create an account. `isAdmin` is a parameter of this function and not of
 * `CreateUserDTO`, so no request body can grant it: the first-run setup makes
 * the first account an admin, and callers promote others deliberately.
 */
export async function createUser(
  data: CreateUserDTO,
  options: { isAdmin?: boolean } = {},
): Promise<PublicUser> {
  const [user] = await db
    .insert(users)
    .values({
      email: data.email,
      password: await hashPassword(data.password),
      name: data.name,
      isAdmin: options.isAdmin ?? false,
    })
    .onConflictDoNothing({ target: users.email })
    .returning(publicColumns);
  if (!user) throw Boom.conflict("User with this email already exists");
  return user;
}

/** True once any account exists — first-run setup is closed from then on. */
export async function hasAnyUser(): Promise<boolean> {
  const [row] = await db.select({ id: users.id }).from(users).limit(1);
  return row !== undefined;
}

/**
 * First-run setup: create the very first account, an admin. Refused once any
 * account exists. The route signs the account in with `startSession`.
 */
export async function setupFirstUser(data: CreateUserDTO): Promise<PublicUser> {
  const closed = () => Boom.forbidden("Setup is already complete. Sign in instead.");
  // Spares a closed setup the password hash. The insert below is what decides.
  if (await hasAnyUser()) throw closed();

  const [user] = await db
    .insert(users)
    .values({
      // One statement lets exactly one of any racing setups in. On an empty
      // table this is NULL, so SQLite assigns the id. Otherwise it is an id
      // already taken, so the insert conflicts and writes nothing.
      id: sql`(SELECT min(${users.id}) FROM ${users})`,
      email: data.email,
      password: await hashPassword(data.password),
      name: data.name,
      isAdmin: true,
    })
    .onConflictDoNothing()
    .returning(publicColumns);
  if (!user) throw closed();
  return user;
}

/**
 * @deprecated Use `setupFirstUser`, then `startSession` from
 * `@groot/core/session`, which also sets the cookie.
 */
export async function createFirstUser(data: CreateUserDTO): Promise<SignInResponse> {
  return issueSession(await setupFirstUser(data));
}

export async function getUserById({ userId }: { userId: number }): Promise<PublicUser> {
  const user = await findUserById(userId);
  if (!user) {
    throw Boom.notFound(`User with identifier '${userId}' not found`);
  }
  return toPublicUser(user);
}

export async function getAllUsers(): Promise<PublicUser[]> {
  return db.select(publicColumns).from(users).orderBy(users.id);
}
