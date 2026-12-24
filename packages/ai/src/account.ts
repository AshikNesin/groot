import type { CredentialResolver, ProviderAccount, ProviderKind } from "./config";

/** A provider account together with the way to get its key. */
export interface ClientAccount extends ProviderAccount {
  credentials?: CredentialResolver;
}

export interface ProviderAccountInput {
  kind: ProviderKind;
  /** Defaults to the kind. */
  id?: string;
  /** Defaults to the id. */
  name?: string;
  baseUrl?: string;
  settings?: Record<string, unknown>;
  /** Returns the key, called once per request. Leave it out for an account without one. */
  apiKey?: () => string | undefined | Promise<string | undefined>;
}

/** One account, for an app that keeps no provider records of its own. */
export function providerAccount(input: ProviderAccountInput): ClientAccount {
  const { kind, id = kind, name = id, baseUrl, settings = {}, apiKey } = input;
  return {
    id,
    name,
    kind,
    baseUrl: baseUrl ?? null,
    hasCredential: apiKey !== undefined,
    viaProviderId: null,
    settings,
    enabled: true,
    status: "unchecked",
    statusDetail: null,
    ...(apiKey ? { credentials: { resolve: async () => apiKey() } } : {}),
  };
}

/** The variables `gatewayAccount` reads, all in `@groot/core`'s `env`. */
export interface GatewayEnv {
  TINY_AIGW_BASE_URL?: string;
  TINY_AIGW_API_KEY?: string;
  CLOUDFLARE_API_KEY?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_GATEWAY_ID?: string;
}

/** Whether env names any part of a gateway, complete or not. */
export function hasGatewayEnv(env: GatewayEnv): boolean {
  return Boolean(
    env.TINY_AIGW_BASE_URL ||
    env.CLOUDFLARE_API_KEY ||
    env.CLOUDFLARE_ACCOUNT_ID ||
    env.CLOUDFLARE_GATEWAY_ID,
  );
}

/**
 * The account of the gateway an app's env names: tiny-ai-gateway when
 * `TINY_AIGW_BASE_URL` is set (its key is optional), else Cloudflare AI Gateway.
 * `appName` goes to tiny-ai-gateway with every call on the account.
 */
export function gatewayAccount(
  env: GatewayEnv,
  { appName }: { appName?: string } = {},
): ClientAccount {
  if (env.TINY_AIGW_BASE_URL) {
    return providerAccount({
      kind: "tiny-ai-gateway",
      baseUrl: env.TINY_AIGW_BASE_URL,
      ...(appName ? { settings: { appName } } : {}),
      ...(env.TINY_AIGW_API_KEY ? { apiKey: () => env.TINY_AIGW_API_KEY } : {}),
    });
  }
  const { CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_GATEWAY_ID: gatewayId } = env;
  if (accountId && gatewayId && env.CLOUDFLARE_API_KEY) {
    return providerAccount({
      kind: "cloudflare-ai-gateway",
      settings: { accountId, gatewayId },
      apiKey: () => env.CLOUDFLARE_API_KEY,
    });
  }
  throw new Error(
    "No AI gateway is configured. Set TINY_AIGW_BASE_URL, or all of CLOUDFLARE_API_KEY, " +
      "CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_GATEWAY_ID.",
  );
}
