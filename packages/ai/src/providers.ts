import type { Api, ClassifierApi, ClassifierModel, Model } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { googleGenerativeAIApi } from "@earendil-works/pi-ai/api/google-generative-ai.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { classifySystemOne } from "@earendil-works/pi-ai/api/system-one-shared";
import { createProvider, type Provider } from "@earendil-works/pi-ai/models";
import { ANTHROPIC_MODELS } from "@earendil-works/pi-ai/providers/anthropic.models";
import { CLOUDFLARE_AI_GATEWAY_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-ai-gateway.models";
import { cloudflareStreams } from "@earendil-works/pi-ai/providers/cloudflare-stream";
import { CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-workers-ai.models";
import { wrapAnthropicDocumentApi } from "./anthropic-documents";
import type { CredentialResolver, ModelConfig, ModelRow, ProviderAccount } from "./config";
import { CLOUDFLARE_GATEWAY_HOST, kindSpec, type ChatApi, type ExtraKinds } from "./kinds";
import { wrapOpenAICompletionsApi } from "./openai-compat";
import { appNameHeaders, tinyAiGatewayApi, tinyAiGatewayRoot } from "./tiny-ai-gateway";
import { lastSegment, trimSlash } from "./util";
import { workersAiTransport } from "./workers-ai";

/** An empty pi-ai registry: `setProvider` each of `buildProviders`' results on it. */
export { createModels } from "@earendil-works/pi-ai/models";

export interface BuildProvidersOptions {
  /** Names the app to tiny-ai-gateway, as `X-App-Name` on every call. */
  appName?: string;
  /** Kinds the app adds. One with an `api` is built like a built-in kind; one without is left to the app. */
  kinds?: ExtraKinds;
}

export const classifierProviderId = (accountId: string) => `${accountId}:classifier`;

const safeOpenAICompletionsApi = () => wrapOpenAICompletionsApi(openAICompletionsApi());
const documentAnthropicApi = () => wrapAnthropicDocumentApi(anthropicMessagesApi());

const API_FACTORIES: Record<ChatApi, () => ReturnType<typeof openAICompletionsApi>> = {
  "anthropic-messages": documentAnthropicApi,
  "openai-completions": safeOpenAICompletionsApi,
  "openai-responses": openAIResponsesApi,
  "google-generative-ai": googleGenerativeAIApi,
};

const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

const ANTHROPIC_CATALOG = new Map(
  (Object.values(ANTHROPIC_MODELS) as Model<Api>[]).map((model) => [model.id, model]),
);

const GATEWAY_CATALOG = new Map(
  (Object.values(CLOUDFLARE_AI_GATEWAY_MODELS) as Model<Api>[]).map((model) => {
    const anthropic =
      model.api === "anthropic-messages" ? ANTHROPIC_CATALOG.get(model.id) : undefined;
    return [
      model.id,
      anthropic
        ? ({ ...model, compat: { ...anthropic.compat, ...model.compat } } as Model<Api>)
        : model,
    ];
  }),
);

const WORKERS_AI_CLASSIFIERS = new Map(
  (Object.values(CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS) as ClassifierModel<ClassifierApi>[]).map(
    (model) => [model.id, model],
  ),
);

function chatModel(
  row: ModelRow,
  providerId: string,
  api: ChatApi,
  baseUrl: string,
  base?: Model<Api>,
): Model<Api> {
  return {
    ...base,
    id: row.upstreamId,
    name: row.name,
    api,
    provider: providerId,
    baseUrl,
    reasoning: row.reasoning,
    input: row.imageInput ? ["text", "image"] : ["text"],
    contextWindow: row.contextWindow,
    maxTokens: row.maxOutputTokens,
    cost: base?.cost ?? ZERO_COST,
    ...(row.compat ? { compat: { ...base?.compat, ...row.compat } } : {}),
    ...thinkingMap(base, row.compat),
  } as Model<Api>;
}

function thinkingMap(base: Model<Api> | undefined, compat: Record<string, unknown> | null) {
  const adaptive =
    compat?.forceAdaptiveThinking === true ||
    (base?.compat as { forceAdaptiveThinking?: boolean } | undefined)?.forceAdaptiveThinking;
  return adaptive ? { thinkingLevelMap: { ...base?.thinkingLevelMap, off: null } } : {};
}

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

const ANTHROPIC_PREFIX = "anthropic/";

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

/** The pi provider and model id that serve one of an account's chat models. */
export function chatModelRoute(
  account: Pick<ProviderAccount, "id" | "kind">,
  upstreamId: string,
): { providerId: string; upstreamId: string } {
  return account.kind === "cloudflare-ai-gateway"
    ? gatewayModelRoute(account, upstreamId)
    : { providerId: account.id, upstreamId };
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

function keyAuth(name: string, account: ProviderAccount, credentials: CredentialResolver) {
  return {
    apiKey: {
      name,
      resolve: async ({ signal }: { signal: AbortSignal }) => {
        if (!account.hasCredential) return { auth: { apiKey: "no-key" }, source: "none" };
        const key = await credentials.resolve(account.id, signal);
        return key ? { auth: { apiKey: key }, source: "vault" } : undefined;
      },
    },
  };
}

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

function gatewayProviders(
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

function gatewayRouteProvider(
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

/**
 * What the gateway's chat completions accept: it speaks the plain OpenAI shape
 * to every provider behind it, so pi-ai must not guess from its hostname.
 */
function tinyAiGatewayCompat(modelId: string, reasoning: boolean) {
  // A gateway may list a GPT model under any provider's name. The open-weight
  // gpt-oss models run on servers that take the older field.
  const openai = /^(?:gpt-(?!oss)|o\d)/.test(lastSegment(modelId));
  return {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: reasoning,
    supportsUsageInStreaming: true,
    supportsStrictMode: false,
    thinkingFormat: "openai",
    maxTokensField: openai ? "max_completion_tokens" : "max_tokens",
  };
}

function tinyAiGatewayModel(row: ModelRow, providerId: string, root: string): Model<Api> {
  const { api: _api, ...compat } = row.compat ?? {};
  return tinyAiGatewayApi(row.upstreamId, row.compat) === "anthropic-messages"
    ? chatModel(
        { ...row, compat },
        providerId,
        "anthropic-messages",
        root,
        ANTHROPIC_CATALOG.get(lastSegment(row.upstreamId)),
      )
    : chatModel(
        { ...row, compat: { ...tinyAiGatewayCompat(row.upstreamId, row.reasoning), ...compat } },
        providerId,
        "openai-completions",
        `${root}/v1`,
      );
}

/**
 * The gateway checks any key it is sent and never falls back to the caller's
 * network identity, so an account without one sends no auth header at all.
 */
function tinyAiGatewayProvider(
  account: ProviderAccount,
  rows: readonly ModelRow[],
  credentials: CredentialResolver,
  appName: string | undefined,
): Provider | undefined {
  const root = tinyAiGatewayRoot(account.baseUrl ?? "");
  if (!root) return undefined;
  const saved = account.settings.appName;
  const headers = appNameHeaders(appName ?? (typeof saved === "string" ? saved : undefined));
  return createProvider({
    id: account.id,
    name: account.name,
    baseUrl: root,
    auth: {
      apiKey: {
        name: "tiny-ai-gateway key",
        resolve: async ({ signal }: { signal: AbortSignal }) => {
          if (!account.hasCredential) {
            return {
              auth: {
                apiKey: "unused",
                headers: { ...headers, Authorization: null, "x-api-key": null },
              },
              source: "none",
            };
          }
          const key = await credentials.resolve(account.id, signal);
          return key ? { auth: { apiKey: key, headers }, source: "vault" } : undefined;
        },
      },
    },
    models: rows
      .filter((row) => row.type === "chat")
      .map((row) => tinyAiGatewayModel(row, account.id, root)),
    api: {
      "anthropic-messages": documentAnthropicApi(),
      "openai-completions": safeOpenAICompletionsApi(),
    },
  }) as Provider;
}

function withOpenRouterCaching(row: ModelRow, baseUrl: string): ModelRow {
  const claudeOnOpenRouter =
    URL.canParse(baseUrl) &&
    new URL(baseUrl).hostname === "openrouter.ai" &&
    row.upstreamId.startsWith(ANTHROPIC_PREFIX);
  return claudeOnOpenRouter
    ? { ...row, compat: { cacheControlFormat: "anthropic", ...row.compat } }
    : row;
}

/** The pi providers that serve every enabled account's models. */
export function buildProviders(
  config: ModelConfig,
  credentials: CredentialResolver,
  options: BuildProvidersOptions = {},
): Provider[] {
  const byId = new Map(config.providers.map((account) => [account.id, account]));
  const providers: Provider[] = [];
  for (const account of config.providers) {
    if (!account.enabled) continue;
    const rows = config.models.filter((row) => row.providerId === account.id);
    if (account.kind === "cloudflare-ai-gateway") {
      providers.push(...gatewayProviders(account, rows, credentials));
      continue;
    }
    if (account.kind === "tiny-ai-gateway") {
      const provider = tinyAiGatewayProvider(account, rows, credentials, options.appName);
      if (provider) providers.push(provider);
      continue;
    }
    if (account.viaProviderId) {
      const gateway = byId.get(account.viaProviderId);
      if (!gateway?.enabled) continue;
      const route = gatewayRouteProvider(account, gateway, rows, credentials);
      if (route) providers.push(route);
      continue;
    }
    const spec = kindSpec(account.kind, options.kinds);
    const { api } = spec;
    if (!api) continue;
    const baseUrl = trimSlash(account.baseUrl || spec.defaultBaseUrl || "");
    if (!baseUrl) continue;
    providers.push(
      createProvider({
        id: account.id,
        name: account.name,
        baseUrl,
        auth: keyAuth(`${spec.label} key`, account, credentials),
        models: rows
          .filter((row) => row.type === "chat")
          .map((row) => chatModel(withOpenRouterCaching(row, baseUrl), account.id, api, baseUrl)),
        api: API_FACTORIES[api](),
      }) as Provider,
    );
  }
  return providers;
}
