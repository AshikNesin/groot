import { Buffer } from "node:buffer";
import { and, desc, eq, count, exists, lt, ne } from "drizzle-orm";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { Boom } from "../errors";
import { logger } from "../logger";
import { db, passkeys, type Passkey } from "../database";
import { findUserById, toPublicUser, type PublicUser } from "../auth/auth.service";
import type { SignInResponse } from "../auth/auth.schema";
import type { PasskeySummary } from "./passkey.schema";
import { issueSession } from "../session/token";
import { fromBase64Url, utf8Decode } from "../utils/encoding.utils";
import { createNamespaceKv } from "../kv";
import {
  describePasskey,
  generateDeviceName,
  generatePasskeyAuthenticationOptions,
  generatePasskeyRegistrationOptions,
  verifyPasskeyAuthentication,
  verifyPasskeyRegistration,
} from "./webauthn.utils";

// The wire type lives in passkey.schema; re-exported here so existing imports
// from passkey.service keep working.
export type { PasskeySummary };

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const challengeKv = createNamespaceKv("passkey:challenge");

function toSummary(passkey: Passkey, total: number): PasskeySummary {
  return {
    id: passkey.id,
    credentialName: passkey.credentialName,
    ...describePasskey(passkey),
    backedUp: passkey.backedUp,
    canDelete: total > 1,
    lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
    createdAt: passkey.createdAt.toISOString(),
  };
}

async function countPasskeys(userId: number): Promise<number> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(passkeys)
    .where(eq(passkeys.userId, userId));
  return total;
}

/**
 * What a challenge was issued for. A challenge is issued, then consumed once
 * by the matching verification or left to expire; one issued for sign-in
 * never verifies a registration, and a registration challenge only verifies
 * for the user it was issued to.
 */
type ChallengeIssue = { purpose: "authenticate" } | { purpose: "register"; userId: number };

async function storeChallenge(challenge: string, issue: ChallengeIssue): Promise<void> {
  await challengeKv.set(challenge, issue, CHALLENGE_TTL_MS);
}

/**
 * Challenges are single use: `take` deletes a live one and returns it in one
 * statement, so of two concurrent verifications of one challenge only one
 * passes. A challenge issued for something else is consumed and refused.
 */
async function consumeChallenge(challenge: string, expected: ChallengeIssue): Promise<boolean> {
  const issue = await challengeKv.take<ChallengeIssue>(challenge);
  if (!issue || typeof issue !== "object") return false;
  if (issue.purpose === "register" && expected.purpose === "register") {
    return issue.userId === expected.userId;
  }
  return issue.purpose === expected.purpose;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function extractChallengeFromResponse(response: { response: { clientDataJSON: string } }): string {
  try {
    const clientData = JSON.parse(utf8Decode(fromBase64Url(response.response.clientDataJSON)));
    if (!clientData.challenge) throw Boom.badRequest("Missing challenge in WebAuthn response");
    return clientData.challenge;
  } catch (error) {
    if (Boom.isHttpError(error)) throw error;
    throw Boom.badRequest("Invalid WebAuthn response: malformed clientDataJSON");
  }
}

async function passkeysForUser(userId: number): Promise<Passkey[]> {
  return db
    .select()
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .orderBy(desc(passkeys.createdAt));
}

export async function generateRegistrationOptions({
  userId,
}: {
  userId: number;
}): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const user = await findUserById(userId);
  if (!user) throw Boom.notFound("User not found");

  const options = await generatePasskeyRegistrationOptions(user, await passkeysForUser(userId));
  await storeChallenge(options.challenge, { purpose: "register", userId });
  logger.debug({ userId, email: user.email }, "Generated passkey registration options");
  return options;
}

export async function verifyRegistration({
  userId,
  response,
  credentialName,
}: {
  userId: number;
  response: RegistrationResponseJSON;
  credentialName?: string;
}): Promise<PasskeySummary> {
  const challenge = extractChallengeFromResponse(response);
  if (!(await consumeChallenge(challenge, { purpose: "register", userId }))) {
    throw Boom.badRequest("Challenge not found or expired");
  }

  const verification = await verifyPasskeyRegistration(response, challenge).catch(
    (error: unknown) => {
      // Malformed attestation data is a client error, not a server fault.
      throw Boom.badRequest(`Passkey registration verification failed: ${errorMessage(error)}`);
    },
  );
  if (!verification.verified || !verification.registrationInfo) {
    throw Boom.badRequest("Passkey registration verification failed");
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  if (!credential?.id) throw Boom.badRequest("Missing credential ID in registration info");
  if (!credential.publicKey) throw Boom.badRequest("Missing public key in registration info");

  const name =
    credentialName || generateDeviceName(response.authenticatorAttachment, credential.transports);

  // One insert, no read first: a second registration of the credential, even
  // one racing this, finds the unique index and gets the worded 409.
  const [passkey] = await db
    .insert(passkeys)
    .values({
      userId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter ?? 0,
      deviceType: credentialDeviceType ?? null,
      backedUp: Boolean(credentialBackedUp),
      transports: credential.transports ?? [],
      credentialName: name,
    })
    .onConflictDoNothing({ target: passkeys.credentialId })
    .returning();
  if (!passkey) throw Boom.conflict("This passkey is already registered");

  logger.info({ userId, passkeyId: passkey.id, credentialName: name }, "Passkey registered");
  return toSummary(passkey, await countPasskeys(userId));
}

/**
 * Options for a passkey sign-in. Every request gets the same shape: the
 * browser offers the discoverable credentials it holds for the site, so no
 * `allowCredentials` is sent. Narrowing them to one user's passkeys told an
 * unauthenticated caller whether an email belonged to an account that uses
 * passkeys, and handed out that account's credential IDs.
 *
 * `email` is accepted, and ignored, so a client that sends it keeps working.
 */
export async function generateAuthenticationOptions(
  _input: { email?: string } = {},
): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const options = await generatePasskeyAuthenticationOptions();
  await storeChallenge(options.challenge, { purpose: "authenticate" });
  logger.debug("Generated passkey authentication options");
  return options;
}

/**
 * Verify a passkey assertion against a challenge this server issued: the
 * account on success, a plain 400/401 otherwise (never `SESSION_INVALID`).
 * The route signs it in with `startSession`.
 */
export async function authenticatePasskey({
  response,
}: {
  response: AuthenticationResponseJSON;
}): Promise<PublicUser> {
  const challenge = extractChallengeFromResponse(response);
  if (!(await consumeChallenge(challenge, { purpose: "authenticate" }))) {
    throw Boom.badRequest("Challenge not found or expired");
  }

  const [passkey] = await db
    .select()
    .from(passkeys)
    .where(eq(passkeys.credentialId, response.id))
    .limit(1);
  if (!passkey) throw Boom.unauthorized("Passkey not found");

  const verification = await verifyPasskeyAuthentication(response, challenge, passkey).catch(
    (error: unknown) => {
      throw Boom.unauthorized(`Passkey authentication verification failed: ${errorMessage(error)}`);
    },
  );
  if (!verification.verified) {
    throw Boom.unauthorized("Passkey authentication verification failed");
  }

  const user = await findUserById(passkey.userId);
  if (!user) throw Boom.unauthorized("User not found");

  // The signature counter only moves forward (an authenticator without one
  // stays at 0). The WHERE repeats the verifier's check against the stored
  // counter, so of two racing clones that send one count, one signs in.
  const { newCounter } = verification.authenticationInfo;
  const [used] = await db
    .update(passkeys)
    .set({ counter: newCounter, lastUsedAt: new Date() })
    .where(
      and(
        eq(passkeys.id, passkey.id),
        newCounter === 0 ? eq(passkeys.counter, 0) : lt(passkeys.counter, newCounter),
      ),
    )
    .returning({ id: passkeys.id });
  if (!used) throw Boom.unauthorized("Passkey authentication verification failed");

  logger.info({ userId: user.id, passkeyId: passkey.id }, "User authenticated with passkey");
  return toPublicUser(user);
}

/**
 * @deprecated Use `authenticatePasskey`, then `startSession` from
 * `@groot/core/session`, which also sets the cookie.
 */
export async function verifyAuthentication(input: {
  response: AuthenticationResponseJSON;
}): Promise<SignInResponse> {
  return issueSession(await authenticatePasskey(input));
}

export async function listPasskeys({ userId }: { userId: number }): Promise<PasskeySummary[]> {
  const rows = await passkeysForUser(userId);
  return rows.map((passkey) => toSummary(passkey, rows.length));
}

async function findOwnedPasskey(userId: number, passkeyId: number): Promise<Passkey> {
  const [passkey] = await db
    .select()
    .from(passkeys)
    .where(and(eq(passkeys.id, passkeyId), eq(passkeys.userId, userId)))
    .limit(1);
  if (!passkey) throw Boom.notFound("Passkey not found");
  return passkey;
}

export async function deletePasskey({
  passkeyId,
  userId,
}: {
  passkeyId: number;
  userId: number;
}): Promise<void> {
  // One compare-and-set DELETE: the row goes only while another passkey of the
  // same user still exists, so two concurrent deletes can never remove the last.
  const others = db
    .select({ id: passkeys.id })
    .from(passkeys)
    .where(and(eq(passkeys.userId, userId), ne(passkeys.id, passkeyId)));
  const deleted = await db
    .delete(passkeys)
    .where(and(eq(passkeys.id, passkeyId), eq(passkeys.userId, userId), exists(others)))
    .returning({ id: passkeys.id });
  if (deleted.length === 0) {
    await findOwnedPasskey(userId, passkeyId);
    throw Boom.badRequest("Cannot delete the last passkey. Please add another passkey first.");
  }
  logger.info({ userId, passkeyId }, "Passkey deleted");
}

export async function updatePasskeyName({
  passkeyId,
  userId,
  credentialName,
}: {
  passkeyId: number;
  userId: number;
  credentialName: string;
}): Promise<PasskeySummary> {
  // One compare-and-set UPDATE, scoped to the owner: a passkey of another
  // user, or one deleted while this request was in flight, matches no row.
  const [updated] = await db
    .update(passkeys)
    .set({ credentialName })
    .where(and(eq(passkeys.id, passkeyId), eq(passkeys.userId, userId)))
    .returning();
  if (!updated) throw Boom.notFound("Passkey not found");
  logger.info({ userId, passkeyId, credentialName }, "Passkey renamed");
  return toSummary(updated, await countPasskeys(userId));
}
