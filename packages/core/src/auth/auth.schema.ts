import { z } from "zod";
import { defineContract, json } from "../contract";

// Shared field shapes — composed by the auth schemas below. These are pure
// Zod (no server-only imports) so the client can reuse them for form
// validation (single source of truth).
const emailField = z.email("Invalid email address");
const passwordField = z.string().min(6, "Password must be at least 6 characters");

/**
 * Login schema. The password only has to be present: the length rule is for
 * new passwords, and applying it here would refuse a short wrong guess with a
 * policy message instead of "invalid credentials", and lock out an account
 * whose password predates the rule.
 */
export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password"),
});

export type LoginDTO = z.infer<typeof loginSchema>;

/**
 * Create user schema (admin API and first-run setup)
 */
export const createUserSchema = z.object({
  email: emailField,
  password: passwordField,
  name: z.string().min(1, "Name is required").optional(),
});

export type CreateUserDTO = z.infer<typeof createUserSchema>;

/**
 * An account's public fields, never the password hash, as `GET /auth/me` and
 * the user management routes send them. `email` is any text: the format rule is
 * for sign-in and new accounts, and must not lock out an older row.
 */
const publicUserSchema = z.object({
  id: z.number(),
  email: z.string(),
  name: z.string().nullable(),
  /** `null` only when the row's date cannot be read. That must not end the session. */
  createdAt: z.string().nullable(),
  /** Reaches the admin-only pages (the jobs dashboard). */
  isAdmin: z.boolean(),
});

/**
 * The signed-in user as every sign-in route (`POST /auth/login`,
 * `POST /auth/setup`, `POST /passkey/login/verify`) and `GET /auth/me` return
 * it: the shape the client session store keeps. (`/auth/me` also returns
 * `createdAt`; clients must not rely on it.)
 */
const sessionUserSchema = publicUserSchema.omit({ createdAt: true });
export type SessionUser = z.infer<typeof sessionUserSchema>;

/**
 * The body of every sign-in route: the user, and the session token for
 * clients that send `Authorization: Bearer` instead of the cookie.
 */
export const signInResponseSchema = z.object({ token: z.string(), user: sessionUserSchema });
export type SignInResponse = z.infer<typeof signInResponseSchema>;

/** Whether the first account still needs creating. */
const setupStatusSchema = z.object({ needsSetup: z.boolean() });
export type SetupStatus = z.infer<typeof setupStatusSchema>;

/**
 * `auth.routes.ts` answers it. The session store and `useSetupStatus` in the
 * shell call it. The `users` pair needs `X-Admin-Auth-Key`, so no page calls it.
 */
export const authContract = defineContract("/auth", {
  login: { route: "POST /login", body: loginSchema, returns: json(signInResponseSchema) },
  setupStatus: { route: "GET /setup", returns: json(setupStatusSchema) },
  setup: { route: "POST /setup", body: createUserSchema, returns: json(signInResponseSchema, 201) },
  logout: { route: "POST /logout", returns: json(z.object({ status: z.string() })) },
  me: { route: "GET /me", returns: json(publicUserSchema) },
  createUser: {
    route: "POST /users",
    body: createUserSchema,
    returns: json(publicUserSchema, 201),
  },
  users: { route: "GET /users", returns: json(z.array(publicUserSchema)) },
});
