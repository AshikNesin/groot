import { z } from "zod";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { signInResponseSchema } from "../auth/auth.schema";
import { defineContract, empty, json } from "../contract";

/**
 * A WebAuthn message as JSON carries it. The library types its extensions `K`
 * with browser objects, which JSON has no form for, so here they are any object.
 */
type WebAuthnJson<T, K extends keyof T> = Omit<T, K> & { [P in keyof Pick<T, K>]: object };

/** Which authenticator holds a passkey; the client picks the icon from this. */
const passkeyKindSchema = z.enum(["security-key", "synced", "device"]);
export type PasskeyKind = z.infer<typeof passkeyKindSchema>;

/**
 * A passkey as the server presents it over JSON: no key material and no
 * credential id. `canDelete` is false for a user's last passkey, which the
 * server refuses to delete.
 */
const passkeySummarySchema = z.object({
  id: z.number(),
  credentialName: z.string().nullable(),
  kind: passkeyKindSchema,
  /** What to call the authenticator, e.g. "Security key (USB)". */
  label: z.string(),
  backedUp: z.boolean(),
  canDelete: z.boolean(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type PasskeySummary = z.infer<typeof passkeySummarySchema>;

/**
 * Schema for verifying passkey registration. `response` is not checked or
 * trimmed here: authenticators add fields of their own, and the verification in
 * `passkey.service.ts` refuses one it cannot read.
 */
export const verifyRegistrationSchema = z.object({
  response: z.custom<WebAuthnJson<RegistrationResponseJSON, "clientExtensionResults">>(),
  credentialName: z.string().trim().min(1).max(100).optional(),
});

/**
 * Schema for verifying passkey authentication. `response` is as unchecked as in
 * a registration.
 */
export const verifyAuthenticationSchema = z.object({
  response: z.custom<WebAuthnJson<AuthenticationResponseJSON, "clientExtensionResults">>(),
});

/**
 * Schema for generating authentication options
 */
export const generateAuthenticationOptionsSchema = z.object({
  email: z.email().trim().toLowerCase().optional(),
});

/**
 * Schema for updating passkey name
 */
export const updatePasskeyNameSchema = z.object({
  credentialName: z
    .string()
    .trim()
    .min(1, "Passkey name must not be empty")
    .max(100, "Passkey name must be at most 100 characters"),
});

/**
 * `passkey.routes.ts` answers it; the session store and `passkeyService` in the
 * shell call it. The two sets of options are the library's, sent whole: the
 * browser needs every field for the ceremony, and none of them is secret.
 */
export const passkeyContract = defineContract("/passkey", {
  registerOptions: {
    route: "POST /register/options",
    returns: json(z.custom<WebAuthnJson<PublicKeyCredentialCreationOptionsJSON, "extensions">>()),
  },
  registerVerify: {
    route: "POST /register/verify",
    body: verifyRegistrationSchema,
    returns: json(passkeySummarySchema),
  },
  loginOptions: {
    route: "POST /login/options",
    body: generateAuthenticationOptionsSchema,
    returns: json(z.custom<WebAuthnJson<PublicKeyCredentialRequestOptionsJSON, "extensions">>()),
  },
  loginVerify: {
    route: "POST /login/verify",
    body: verifyAuthenticationSchema,
    returns: json(signInResponseSchema),
  },
  list: { route: "GET /list", returns: json(z.array(passkeySummarySchema)) },
  remove: { route: "DELETE /:id", returns: empty },
  rename: {
    route: "PATCH /:id",
    body: updatePasskeyNameSchema,
    returns: json(passkeySummarySchema),
  },
});
