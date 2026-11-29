import { sqliteTable, integer, text, blob, index } from "drizzle-orm/sqlite-core";

/**
 * Core tables. Timestamps are stored as integer milliseconds (`timestamp_ms`)
 * so the same schema runs on better-sqlite3, D1 and Durable Object SQLite.
 * App-owned tables live in `apps/web/src/server/db/schema.ts`.
 */

export const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  /** PBKDF2 hash, see `utils/password.utils.ts`. */
  password: text("password").notNull(),
  name: text("name"),
  /**
   * Reaches the admin-only surface (the jobs dashboard and API). Read from the
   * row on every request by `requireSession`, never from the session token,
   * so promoting or demoting an account takes effect at once. The first
   * account is an admin (`setupFirstUser`).
   */
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  /**
   * Which generation of session tokens the account holds. A token is minted
   * with the current value and `requireSession` refuses one from an older
   * value, so logout bumps this and ends every session of the account, on
   * every device: a stolen token dies with them. Stateless JWTs cannot be
   * revoked one by one, and a token a thief holds is one its owner cannot name.
   */
  tokenVersion: integer("token_version").notNull().default(0),
  ...timestamps,
});

export const passkeys = sqliteTable(
  "passkeys",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull().unique(),
    publicKey: blob("public_key", { mode: "buffer" }).notNull(),
    counter: integer("counter").notNull().default(0),
    deviceType: text("device_type"),
    backedUp: integer("backed_up", { mode: "boolean" }).notNull().default(false),
    transports: text("transports", { mode: "json" }).$type<string[]>().notNull().default([]),
    credentialName: text("credential_name"),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [index("passkeys_user_id_idx").on(table.userId)],
);

/** Generic key-value storage (settings, passkey challenges, caches). */
export const kv = sqliteTable(
  "kv",
  {
    key: text("key").primaryKey(),
    /** JSON-encoded value. */
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("kv_expires_at_idx").on(table.expiresAt)],
);

export type User = typeof users.$inferSelect;
export type Passkey = typeof passkeys.$inferSelect;

/**
 * Long-lived keys that sign an MCP client in as their owner
 * (`Authorization: Bearer groot_sk_…`), for clients that take a static header
 * instead of OAuth. Only the key's SHA-256 is stored; the key itself is shown
 * once, when it is made.
 */
export const apiKeys = sqliteTable(
  "api_keys",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The key's first characters, shown so its owner can tell keys apart. */
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    /** Null for a key that does not expire. */
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [index("api_keys_user_id_idx").on(table.userId)],
);

/**
 * OAuth clients that registered themselves (RFC 7591 dynamic client
 * registration). A client that identifies itself by a Client ID Metadata
 * Document URL is never stored: its document is fetched when it asks to be
 * authorized.
 */
export const oauthClients = sqliteTable("oauth_clients", {
  /** The `client_id` handed out at registration. */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris", { mode: "json" }).$type<string[]>().notNull(),
  /** `none` for a public client, else how it sends its secret. */
  tokenEndpointAuthMethod: text("token_endpoint_auth_method", {
    enum: ["none", "client_secret_basic", "client_secret_post"],
  })
    .notNull()
    .default("none"),
  /** SHA-256 of the client secret; null for a public client. */
  secretHash: text("secret_hash"),
  clientUri: text("client_uri"),
  logoUri: text("logo_uri"),
  ...timestamps,
});

/**
 * One app a user let reach the MCP server through OAuth: its current access
 * and refresh tokens (SHA-256 only). A refresh rotates both in one
 * compare-and-set update; deleting the row revokes the app.
 */
export const oauthGrants = sqliteTable(
  "oauth_grants",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** A registered client's id, or a Client ID Metadata Document URL. */
    clientId: text("client_id").notNull(),
    clientName: text("client_name").notNull(),
    /** Space-separated scopes the user granted. */
    scope: text("scope").notNull(),
    /** The RFC 8707 resource (the MCP endpoint URL) the tokens are for. */
    resource: text("resource").notNull(),
    accessTokenHash: text("access_token_hash").notNull().unique(),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }).notNull(),
    refreshTokenHash: text("refresh_token_hash").notNull().unique(),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }).notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [index("oauth_grants_user_id_idx").on(table.userId)],
);

export type ApiKeyRow = typeof apiKeys.$inferSelect;
export type OAuthClient = typeof oauthClients.$inferSelect;
export type OAuthGrant = typeof oauthGrants.$inferSelect;
