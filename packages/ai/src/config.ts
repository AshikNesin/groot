/**
 * The records an app describes its providers and models with. An app with one
 * gateway builds a single account from env (`./account`); an app whose owner
 * manages many loads these from its database.
 */

export type BuiltinProviderKind =
  | "anthropic"
  | "openai-chat"
  | "openai-responses"
  | "gemini"
  | "cloudflare-ai-gateway"
  | "tiny-ai-gateway"
  | "faux";

/** A built-in kind, or the name of one the app passes in through `kinds`. */
export type ProviderKind = BuiltinProviderKind | (string & {});

export type ProviderStatus = "ok" | "unchecked" | "key_rejected" | "unreachable" | "locked";

export interface ProviderAccount {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string | null;
  /** Whether the account has a key. `false` sends none. */
  hasCredential: boolean;
  /** Reach this account through another one, a Cloudflare AI Gateway. */
  viaProviderId: string | null;
  settings: Record<string, unknown>;
  enabled: boolean;
  status: ProviderStatus;
  statusDetail: string | null;
}

export interface ModelRow {
  id: string;
  providerId: string;
  upstreamId: string;
  name: string;
  type: "chat" | "classifier";
  enabled: boolean;
  contextWindow: number;
  maxOutputTokens: number;
  imageInput: boolean;
  reasoning: boolean;
  compat: Record<string, unknown> | null;
  missing: boolean;
}

export interface ModelConfig<Role extends string = string> {
  providers: readonly ProviderAccount[];
  models: readonly ModelRow[];
  /** The model id chosen for each role. */
  roles: Readonly<Partial<Record<Role, string>>>;
}

/** Hands over an account's key, asked for once per request. The package never keeps one. */
export interface CredentialResolver {
  resolve(providerId: string, signal?: AbortSignal): Promise<string | undefined>;
}

export const EMPTY_MODEL_CONFIG: ModelConfig<never> = { providers: [], models: [], roles: {} };
