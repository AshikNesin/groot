import type { ClassifierApi, ClassifierModel } from "@earendil-works/pi-ai";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { classifySystemOne } from "@earendil-works/pi-ai/api/system-one-shared";
import { createProvider, type Provider } from "@earendil-works/pi-ai/models";
import { cloudflareStreams } from "@earendil-works/pi-ai/providers/cloudflare-stream";
import { GATEWAY_CATALOG, WORKERS_AI_CLASSIFIERS } from "./catalogs";
import {
  ANTHROPIC_PREFIX,
  chatModel,
  documentAnthropicApi,
  safeOpenAICompletionsApi,
} from "./chat-model";
import type { CredentialResolver, ModelRow, ProviderAccount } from "./config";
import { CLOUDFLARE_GATEWAY_HOST, type ChatApi } from "./kinds";
import { trimSlash } from "./util";
import { workersAiTransport } from "./workers-ai";

/**
 * Cloudflare AI Gateway: the providers one gateway account serves, its custom
 * providers and classifiers, and an account routed through another's gateway.
 */

export const classifierProviderId = (accountId: string) => `${accountId}:classifier`;

/** A Cloudflare gateway, as the account's `settings` name it. */
interface GatewaySettings {
  accountId: string;
  gatewayId: string;
}

export function gatewaySettings(account: ProviderAccount): GatewaySettings | undefined {
  const { accountId, gatewayId } = account.settings as Partial<GatewaySettings>;
  return typeof accountId === "string" && accountId && typeof gatewayId === "string" && gatewayId
    ? { accountId, gatewayId }
    : undefined;
}

export interface GatewayCustomProvider {
  slug: string;
  basePath?: string;
}

function gatewayCustomProviders(settings: Record<string, unknown>): GatewayCustomProvider[] {
  const list = Array.isArray(settings.customProviders) ? settings.customProviders : [];
  return list.flatMap((entry) => {
    const { slug, basePath } = (entry ?? {}) as Partial<GatewayCustomProvider>;
    return typeof slug === "string" && slug
      ? [{ slug, ...(typeof basePath === "string" && basePath ? { basePath } : {}) }]
      : [];
  });
}

const customProviderId = (accountId: string, slug: string) => `${accountId}:${slug}`;

function customSlugOf(upstreamId: string): string | undefined {
  const slash = upstreamId.indexOf("/");
  const slug = slash > 0 ? upstreamId.slice(0, slash) : "";
  return slug.startsWith("custom-") ? slug : undefined;
}

function customProvidersFor(
  settings: Record<string, unknown>,
  rows: readonly Pick<ModelRow, "upstreamId">[],
): GatewayCustomProvider[] {
  const configured = gatewayCustomProviders(settings);
  const known = new Set(configured.map((p) => p.slug));
  const extra = new Set<string>();
  for (const row of rows) {
    const slug = customSlugOf(row.upstreamId);
    if (slug && !known.has(slug)) extra.add(slug);
  }
  return [...configured, ...[...extra].map((slug) => ({ slug }))];
}

export function gatewayModelRoute(
  account: Pick<ProviderAccount, "id">,
  upstreamId: string,
): { providerId: string; upstreamId: string } {
  const slug = customSlugOf(upstreamId);
  if (slug) {
    return {
      providerId: customProviderId(account.id, slug),
      upstreamId: upstreamId.slice(slug.length + 1),
    };
  }
  return {
    providerId: account.id,
    upstreamId: upstreamId.startsWith(ANTHROPIC_PREFIX)
      ? upstreamId.slice(ANTHROPIC_PREFIX.length)
      : upstreamId,
  };
}

export function gatewayCustomBaseUrl(
  frontDoor: string,
  settings: GatewaySettings,
  provider: GatewayCustomProvider,
): string {
  const basePath = provider.basePath?.replace(/^\/+|\/+$/g, "");
  return [trimSlash(frontDoor), "v1", settings.accountId, settings.gatewayId, provider.slug]
    .concat(basePath ? [basePath] : [])
    .join("/");
}

export const gatewayFrontDoor = (account: ProviderAccount) =>
  trimSlash(account.baseUrl || CLOUDFLARE_GATEWAY_HOST);

function gatewayAuth(
  gateway: ProviderAccount,
  settings: GatewaySettings,
  credentials: CredentialResolver,
) {
  return {
    apiKey: {
      name: "Cloudflare AI Gateway token",
      resolve: async ({ signal }: { signal: AbortSignal }) => {
        const key = gateway.hasCredential
          ? await credentials.resolve(gateway.id, signal)
          : undefined;
        if (gateway.hasCredential && !key) return undefined;
        return {
          auth: {
            headers: {
              ...(key ? { "cf-aig-authorization": `Bearer ${key}` } : {}),
              Authorization: null,
              "x-api-key": null,
            },
          },
          env: {
            CLOUDFLARE_ACCOUNT_ID: settings.accountId,
            CLOUDFLARE_GATEWAY_ID: settings.gatewayId,
          },
          source: "vault",
        };
      },
    },
  };
}

export function gatewayProviders(
  account: ProviderAccount,
  rows: readonly ModelRow[],
  credentials: CredentialResolver,
): Provider[] {
  const settings = gatewaySettings(account);
  if (!settings) return [];
  const frontDoor = gatewayFrontDoor(account);
  const placeholderBase = (url: string) =>
    url.replace(CLOUDFLARE_GATEWAY_HOST, frontDoor).replace(/\/+$/, "");
  const custom = customProvidersFor(account.settings, rows);
  const customOf = (row: ModelRow) => gatewayModelRoute(account, row.upstreamId);
  const chat = rows
    .filter((row) => row.type === "chat" && customOf(row).providerId === account.id)
    .map((row) => {
      const { upstreamId } = customOf(row);
      const base = GATEWAY_CATALOG.get(upstreamId);
      const claude = row.upstreamId.startsWith(ANTHROPIC_PREFIX);
      const api =
        (base?.api as ChatApi | undefined) ??
        (claude ? "anthropic-messages" : "openai-completions");
      const baseUrl = base
        ? placeholderBase(base.baseUrl)
        : `${frontDoor}/v1/{CLOUDFLARE_ACCOUNT_ID}/{CLOUDFLARE_GATEWAY_ID}/${claude ? "anthropic" : "compat"}`;
      return chatModel({ ...row, upstreamId }, account.id, api, baseUrl, base);
    });
  const providers: Provider[] = [
    createProvider({
      id: account.id,
      name: account.name,
      auth: gatewayAuth(account, settings, credentials),
      models: chat,
      api: {
        "anthropic-messages": cloudflareStreams(documentAnthropicApi()),
        "openai-completions": cloudflareStreams(safeOpenAICompletionsApi()),
        "openai-responses": cloudflareStreams(openAIResponsesApi()),
      },
    }) as Provider,
  ];
  for (const provider of custom) {
    const baseUrl = gatewayCustomBaseUrl(frontDoor, settings, provider);
    const id = customProviderId(account.id, provider.slug);
    const models = rows
      .filter((row) => row.type === "chat" && customOf(row).providerId === id)
      .map((row) =>
        chatModel(
          { ...row, upstreamId: customOf(row).upstreamId },
          id,
          "openai-completions",
          baseUrl,
        ),
      );
    if (models.length === 0) continue;
    providers.push(
      createProvider({
        id,
        name: `${account.name} (${provider.slug})`,
        baseUrl,
        auth: gatewayAuth(account, settings, credentials),
        models,
        api: safeOpenAICompletionsApi(),
      }) as Provider,
    );
  }
  const classifiers = rows
    .filter((row) => row.type === "classifier")
    .flatMap((row): ClassifierModel<ClassifierApi>[] => {
      const known = WORKERS_AI_CLASSIFIERS.get(row.upstreamId);
      if (!known) return [];
      return [
        {
          ...known,
          name: row.name,
          provider: classifierProviderId(account.id),
          baseUrl: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(settings.accountId)}/ai`,
        },
      ];
    });
  if (classifiers.length > 0) {
    providers.push(
      createProvider({
        id: classifierProviderId(account.id),
        name: `${account.name} (classifiers)`,
        auth: {
          apiKey: {
            name: "Cloudflare AI Gateway token",
            resolve: async ({ signal }: { signal: AbortSignal }) => {
              const key = await credentials.resolve(account.id, signal);
              if (!key) return undefined;
              return {
                auth: {
                  apiKey: key,
                  headers: {
                    Authorization: `Bearer ${key}`,
                    "cf-aig-authorization": `Bearer ${key}`,
                    "cf-aig-gateway-id": settings.gatewayId,
                  },
                },
                source: "vault",
              };
            },
          },
        },
        models: classifiers,
        classifiers: {
          "cloudflare-workers-ai-system-one": {
            classify: (model, context, options) =>
              classifySystemOne(workersAiTransport, model, context, options),
          },
        },
      }) as Provider,
    );
  }
  return providers;
}

export function gatewayRouteProvider(
  account: ProviderAccount,
  gateway: ProviderAccount,
  rows: readonly ModelRow[],
  credentials: CredentialResolver,
): Provider | undefined {
  const settings = gatewaySettings(gateway);
  const upstream = typeof account.settings.upstream === "string" ? account.settings.upstream : "";
  if (!settings || !upstream) return undefined;
  const basePath =
    typeof account.settings.basePath === "string"
      ? account.settings.basePath.replace(/^\/+|\/+$/g, "")
      : "";
  const baseUrl = [
    gatewayFrontDoor(gateway),
    "v1",
    settings.accountId,
    settings.gatewayId,
    upstream,
  ]
    .concat(basePath ? [basePath] : [])
    .join("/");
  return createProvider({
    id: account.id,
    name: account.name,
    baseUrl,
    auth: gatewayAuth(gateway, settings, credentials),
    models: rows
      .filter((row) => row.type === "chat")
      .map((row) => chatModel(row, account.id, "openai-completions", baseUrl)),
    api: safeOpenAICompletionsApi(),
  }) as Provider;
}
