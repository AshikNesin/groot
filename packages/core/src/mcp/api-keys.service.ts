import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { db, apiKeys, users, type ApiKeyRow } from "../database";
import { Boom } from "../errors";
import { hashToken, randomToken, TOKEN_PREFIX } from "./tokens";
import type { ApiKey, CreatedApiKey } from "./mcp.schema";
import type { AuthUser } from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** `lastUsedAt` is refreshed at most this often, so a busy key is not one write per call. */
const TOUCH_INTERVAL_MS = 60 * 1000;
/** Characters of the key kept for display: the prefix and four more. */
const DISPLAY_LENGTH = TOKEN_PREFIX.apiKey.length + 4;

function toApiKey(row: ApiKeyRow): ApiKey {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listApiKeys({ userId }: { userId: number }): Promise<ApiKey[]> {
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
  return rows.map(toApiKey);
}

/** Make a key for `userId`. The secret is returned this once; only its hash is kept. */
export async function createApiKey({
  userId,
  name,
  expiresInDays,
}: {
  userId: number;
  name: string;
  expiresInDays?: number | null;
}): Promise<CreatedApiKey> {
  const secret = randomToken(TOKEN_PREFIX.apiKey);
  const [row] = await db
    .insert(apiKeys)
    .values({
      userId,
      name,
      prefix: secret.slice(0, DISPLAY_LENGTH),
      keyHash: await hashToken(secret),
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * DAY_MS) : null,
    })
    .returning();
  return { apiKey: toApiKey(row!), secret };
}

export async function deleteApiKey({ userId, id }: { userId: number; id: number }): Promise<void> {
  const deleted = await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)))
    .returning({ id: apiKeys.id });
  if (deleted.length === 0) throw Boom.notFound("API key not found");
}

/**
 * The account a key signs in as, or `undefined` for an unknown or expired
 * key. Records the use, at most once a minute.
 */
export async function verifyApiKey(
  secret: string,
): Promise<{ keyId: number; user: AuthUser; expiresAt: Date | null } | undefined> {
  if (!secret.startsWith(TOKEN_PREFIX.apiKey)) return undefined;
  const [row] = await db
    .select({ key: apiKeys, user: users })
    .from(apiKeys)
    .innerJoin(users, eq(users.id, apiKeys.userId))
    .where(eq(apiKeys.keyHash, await hashToken(secret)))
    .limit(1);
  if (!row) return undefined;
  const now = Date.now();
  if (row.key.expiresAt && row.key.expiresAt.getTime() <= now) return undefined;

  await db
    .update(apiKeys)
    .set({ lastUsedAt: new Date(now) })
    .where(
      and(
        eq(apiKeys.id, row.key.id),
        or(isNull(apiKeys.lastUsedAt), lt(apiKeys.lastUsedAt, new Date(now - TOUCH_INTERVAL_MS))),
      ),
    );
  return {
    keyId: row.key.id,
    user: { userId: row.user.id, email: row.user.email, isAdmin: row.user.isAdmin },
    expiresAt: row.key.expiresAt,
  };
}
