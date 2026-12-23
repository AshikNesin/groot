import type { Api, ClassifierApi, ClassifierModel, Model } from "@earendil-works/pi-ai";
import { ANTHROPIC_MODELS } from "@earendil-works/pi-ai/providers/anthropic.models";
import { CLOUDFLARE_AI_GATEWAY_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-ai-gateway.models";
import { CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-workers-ai.models";
import { DEEPSEEK_MODELS } from "@earendil-works/pi-ai/providers/deepseek.models";
import { FIREWORKS_MODELS } from "@earendil-works/pi-ai/providers/fireworks.models";
import { GOOGLE_MODELS } from "@earendil-works/pi-ai/providers/google.models";
import { GROQ_MODELS } from "@earendil-works/pi-ai/providers/groq.models";
import { MISTRAL_MODELS } from "@earendil-works/pi-ai/providers/mistral.models";
import { OPENAI_MODELS } from "@earendil-works/pi-ai/providers/openai.models";
import { OPENROUTER_MODELS } from "@earendil-works/pi-ai/providers/openrouter.models";
import { TOGETHER_MODELS } from "@earendil-works/pi-ai/providers/together.models";
import { XAI_MODELS } from "@earendil-works/pi-ai/providers/xai.models";
import { ZAI_MODELS } from "@earendil-works/pi-ai/providers/zai.models";
import type { ProviderKind } from "./config";
import { kindSpec, type ExtraKinds } from "./kinds";
import {
  appNameHeaders,
  isTinyAiGatewayList,
  tinyAiGatewayApi,
  tinyAiGatewayRoot,
} from "./tiny-ai-gateway";
import { lastSegment, parseJsonObject, trimSlash } from "./util";

/**
 * Model discovery and endpoint detection. This module holds the model catalogs
 * of a dozen providers, so it has its own import path (`@groot/ai/discovery`)
 * and must never be imported by another module of this package.
 */

export interface DiscoveredModel {
  upstreamId: string;
  name: string;
  type: "chat" | "classifier";
  contextWindow: number;
  maxOutputTokens: number;
  imageInput: boolean;
  reasoning: boolean;
  compat: Record<string, unknown> | null;
  known: boolean;
}

/** The app's own HTTP GET, so it can guard which addresses are asked. */
export type DiscoveryGet = (
  url: string,
  headers: Record<string, string>,
) => Promise<{ status: number; body: string }>;

export interface DiscoverInput {
  kind: ProviderKind;
  baseUrl: string | null;
  apiKey?: string;
  headers?: Record<string, string>;
  get: DiscoveryGet;
  /** Names the app to tiny-ai-gateway. */
  appName?: string;
  /** Kinds the app adds to the built-in ones. */
  kinds?: ExtraKinds;
}

export class DiscoveryError extends Error {
  constructor(
    readonly code: "key_rejected" | "unreachable" | "invalid",
    message: string,
  ) {
    super(message);
    this.name = "DiscoveryError";
  }
}

const MAX_PAGES = 50;
const MAX_MODELS = 5_000;

const values = <T>(catalog: unknown) => Object.values(catalog as Record<string, T>);

const CATALOGS_BY_HOST: readonly [string, Model<Api>[]][] = [
  ["api.anthropic.com", values(ANTHROPIC_MODELS)],
  ["api.openai.com", values(OPENAI_MODELS)],
  ["generativelanguage.googleapis.com", values(GOOGLE_MODELS)],
  ["openrouter.ai", values(OPENROUTER_MODELS)],
  ["api.groq.com", values(GROQ_MODELS)],
  ["api.deepseek.com", values(DEEPSEEK_MODELS)],
  ["api.mistral.ai", values(MISTRAL_MODELS)],
  ["api.together.xyz", values(TOGETHER_MODELS)],
  ["api.z.ai", values(ZAI_MODELS)],
  ["api.x.ai", values(XAI_MODELS)],
  ["api.fireworks.ai", values(FIREWORKS_MODELS)],
];

/** Every catalog's models by id; a provider earlier in the list wins. */
const ANYWHERE = new Map<string, Model<Api>>();
for (const model of CATALOGS_BY_HOST.flatMap(([, models]) => models)) {
  if (!ANYWHERE.has(model.id)) ANYWHERE.set(model.id, model);
}

const GATEWAY_CHAT = values<Model<Api>>(CLOUDFLARE_AI_GATEWAY_MODELS);
const WORKERS_AI_CLASSIFIERS = values<ClassifierModel<ClassifierApi>>(
  CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS,
);

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).hostname : "";
  } catch {
    return "";
  }
};

const STRICT_GATEWAY_PREFIXES = new Set([
  "groq",
  "cerebras",
  "openai",
  "mistral",
  "xai",
  "grok",
  "anthropic",
  "google-ai-studio",
]);

function catalogEntry(
  kind: ProviderKind,
  baseUrl: string | null,
  upstreamId: string,
  kinds: ExtraKinds | undefined,
) {
  if (kind === "cloudflare-ai-gateway") {
    const exact = GATEWAY_CHAT.find((m) => m.id === upstreamId);
    if (exact) return exact;
    const entry = ANYWHERE.get(lastSegment(upstreamId));
    if (!entry) return undefined;
    const prefix = upstreamId.includes("/")
      ? upstreamId.slice(0, upstreamId.indexOf("/")).toLowerCase()
      : "";
    return STRICT_GATEWAY_PREFIXES.has(prefix) ? { ...entry, compat: undefined } : entry;
  }
  const host = hostOf(baseUrl ?? kindSpec(kind, kinds).defaultBaseUrl ?? null);
  const own = CATALOGS_BY_HOST.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1];
  const bare = upstreamId.replace(/^models\//, "");
  const ownExact = own?.find((m) => m.id === bare);
  if (ownExact) return ownExact;
  const fallback = ANYWHERE.get(bare);
  if (fallback) return { ...fallback, compat: undefined };
  if (!bare.includes("/")) return undefined;
  const entry = ANYWHERE.get(lastSegment(bare));
  return entry && { ...entry, name: upstreamId, compat: undefined };
}

/** What is known of a model from its name alone, or the kind's defaults. */
export function resolveCapabilities(
  kind: ProviderKind,
  baseUrl: string | null,
  upstreamId: string,
  name?: string,
  kinds?: ExtraKinds,
): DiscoveredModel {
  const entry = catalogEntry(kind, baseUrl, upstreamId, kinds);
  const { defaults } = kindSpec(kind, kinds);
  return {
    upstreamId,
    name: name ?? entry?.name ?? upstreamId,
    type: "chat",
    contextWindow: entry?.contextWindow ?? defaults.contextWindow,
    maxOutputTokens: entry?.maxTokens ?? defaults.maxOutputTokens,
    imageInput: entry ? (entry.input ?? []).includes("image") : false,
    reasoning: entry?.reasoning ?? false,
    compat: (entry?.compat as Record<string, unknown> | undefined) ?? null,
    known: entry !== undefined,
  };
}

function modelListBody(body: string, what: string): Record<string, unknown> {
  try {
    return parseJsonObject(body);
  } catch {
    throw new DiscoveryError("invalid", `${what} did not answer with a model list.`);
  }
}

async function getJson(
  input: DiscoverInput,
  url: string,
  headers: Record<string, string>,
): Promise<Record<string, unknown>> {
  const { status, body } = await input.get(url, headers);
  if (status === 401 || status === 403) {
    throw new DiscoveryError("key_rejected", `The endpoint refused the key (HTTP ${status}).`);
  }
  if (status < 200 || status >= 300) {
    throw new DiscoveryError("unreachable", `The endpoint answered HTTP ${status}.`);
  }
  return modelListBody(body, "The endpoint");
}

async function listAnthropic(input: DiscoverInput, base: string) {
  const ids: { id: string; name?: string }[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES && ids.length < MAX_MODELS; page++) {
    const url = `${base}/v1/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ""}`;
    const body = await getJson(input, url, {
      "x-api-key": input.apiKey ?? "",
      "anthropic-version": "2023-06-01",
    });
    const data = Array.isArray(body.data) ? body.data : [];
    for (const item of data as { id?: unknown; display_name?: unknown }[]) {
      if (typeof item.id === "string") {
        ids.push({
          id: item.id,
          ...(typeof item.display_name === "string" ? { name: item.display_name } : {}),
        });
      }
    }
    if (body.has_more !== true || typeof body.last_id !== "string") break;
    after = body.last_id;
  }
  return ids;
}

interface ListedModel {
  id: string;
  name?: string;
  context?: number;
  output?: number;
  image?: boolean;
  reasoning?: boolean;
}

const positive = (...values: unknown[]) =>
  values.find((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

function listedModel(item: Record<string, unknown>): ListedModel | undefined {
  if (typeof item.id !== "string") return undefined;
  const top = (item.top_provider ?? {}) as Record<string, unknown>;
  const architecture = (item.architecture ?? {}) as Record<string, unknown>;
  const context = positive(
    item.context_length,
    item.context_window,
    item.max_context_length,
    item.max_input_tokens,
    top.context_length,
  );
  const output = positive(
    top.max_completion_tokens,
    item.max_completion_tokens,
    item.max_output_tokens,
    item.max_tokens,
  );
  const modalities = [
    ...strings(architecture.input_modalities),
    ...strings(item.input_modalities),
    ...strings(item.modalities),
  ];
  const params = strings(item.supported_parameters);
  const image =
    modalities.length > 0
      ? modalities.includes("image")
      : typeof item.supports_vision === "boolean"
        ? item.supports_vision
        : undefined;
  const reasoning =
    params.length > 0
      ? params.includes("reasoning") || params.includes("include_reasoning")
      : typeof item.supports_reasoning === "boolean"
        ? item.supports_reasoning
        : undefined;
  return {
    id: item.id,
    ...(typeof item.name === "string" ? { name: item.name } : {}),
    ...(context ? { context } : {}),
    ...(output ? { output } : {}),
    ...(image !== undefined ? { image } : {}),
    ...(reasoning !== undefined ? { reasoning } : {}),
  };
}

async function openAiList(input: DiscoverInput, base: string): Promise<Record<string, unknown>[]> {
  const body = await getJson(
    input,
    `${base}/models`,
    input.headers ?? (input.apiKey ? { Authorization: `Bearer ${input.apiKey}` } : {}),
  );
  const data: unknown[] = Array.isArray(body.data) ? body.data : [];
  return data
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .slice(0, MAX_MODELS);
}

function openAiModel(
  { kind, kinds }: Pick<DiscoverInput, "kind" | "kinds">,
  base: string,
  item: Record<string, unknown>,
): DiscoveredModel[] {
  const listed = listedModel(item);
  return listed
    ? [withListed(resolveCapabilities(kind, base, listed.id, listed.name, kinds), listed)]
    : [];
}

/**
 * tiny-ai-gateway names the provider model behind each entry, so an alias or a
 * route is described by that model, under its own name.
 */
function tinyAiGatewayModel(item: Record<string, unknown>): DiscoveredModel[] {
  const listed = listedModel(item);
  if (!listed) return [];
  const { id } = listed;
  const upstream = typeof item.upstream === "string" && item.upstream ? item.upstream : id;
  const known = resolveCapabilities("tiny-ai-gateway", null, upstream);
  const aliasOfClaude =
    item.format === "anthropic" && tinyAiGatewayApi(id) !== "anthropic-messages";
  const model: DiscoveredModel = {
    ...known,
    upstreamId: id,
    name: id === upstream ? known.name : id,
    compat: aliasOfClaude ? { ...anthropicCompat(upstream), api: "anthropic-messages" } : null,
  };
  const reasoning = typeof item.reasoning === "boolean" ? { reasoning: item.reasoning } : {};
  return [withListed(model, { ...listed, ...reasoning })];
}

const anthropicCompat = (upstream: string) =>
  values<Model<Api>>(ANTHROPIC_MODELS).find((m) => m.id === lastSegment(upstream))?.compat;

function withListed(model: DiscoveredModel, listed: ListedModel): DiscoveredModel {
  return {
    ...model,
    ...(listed.context ? { contextWindow: listed.context } : {}),
    ...(listed.output
      ? { maxOutputTokens: Math.min(listed.output, listed.context ?? listed.output) }
      : {}),
    ...(listed.image !== undefined ? { imageInput: listed.image } : {}),
    ...(listed.reasoning !== undefined ? { reasoning: listed.reasoning } : {}),
  };
}

async function listGemini(input: DiscoverInput, base: string) {
  const out: { id: string; name?: string; context?: number; output?: number }[] = [];
  let token: string | undefined;
  for (let page = 0; page < MAX_PAGES && out.length < MAX_MODELS; page++) {
    const url = `${base}/models?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`;
    const body = await getJson(input, url, { "x-goog-api-key": input.apiKey ?? "" });
    const models = Array.isArray(body.models) ? body.models : [];
    for (const item of models as Record<string, unknown>[]) {
      const methods = Array.isArray(item.supportedGenerationMethods)
        ? item.supportedGenerationMethods
        : [];
      if (typeof item.name !== "string" || !methods.includes("generateContent")) continue;
      out.push({
        id: item.name.replace(/^models\//, ""),
        ...(typeof item.displayName === "string" ? { name: item.displayName } : {}),
        ...(typeof item.inputTokenLimit === "number" ? { context: item.inputTokenLimit } : {}),
        ...(typeof item.outputTokenLimit === "number" ? { output: item.outputTokenLimit } : {}),
      });
    }
    if (typeof body.nextPageToken !== "string" || !body.nextPageToken) break;
    token = body.nextPageToken;
  }
  return out;
}

function gatewayModel(baseUrl: string | null, model: Model<Api>): DiscoveredModel {
  const resolved = resolveCapabilities("cloudflare-ai-gateway", baseUrl, model.id);
  return model.id.startsWith("workers-ai/")
    ? { ...resolved, name: `${resolved.name} (Workers AI)` }
    : resolved;
}

export async function discoverModels(input: DiscoverInput): Promise<DiscoveredModel[]> {
  const { kind, kinds } = input;
  if (kind === "faux") return [];
  if (kind === "cloudflare-ai-gateway") {
    return [
      ...GATEWAY_CHAT.map((m) => gatewayModel(input.baseUrl, m)),
      ...WORKERS_AI_CLASSIFIERS.map((m) => ({
        upstreamId: m.id,
        name: m.name,
        type: "classifier" as const,
        contextWindow: m.contextWindow,
        maxOutputTokens: 0,
        imageInput: false,
        reasoning: false,
        compat: null,
        known: true,
      })),
    ];
  }
  const spec = kindSpec(kind, kinds);
  const base = trimSlash(input.baseUrl ?? spec.defaultBaseUrl ?? "");
  if (!base) throw new DiscoveryError("invalid", "The account has no endpoint.");
  if (kind === "tiny-ai-gateway") {
    const auth: Record<string, string> = input.apiKey
      ? { Authorization: `Bearer ${input.apiKey}` }
      : {};
    const headers = { ...(input.headers ?? auth), ...appNameHeaders(input.appName) };
    const list = await openAiList({ ...input, headers }, `${tinyAiGatewayRoot(base)}/v1`);
    return list.flatMap(tinyAiGatewayModel);
  }
  if (spec.api === "anthropic-messages") {
    return (await listAnthropic(input, base))
      .slice(0, MAX_MODELS)
      .map((m) => resolveCapabilities(kind, base, m.id, m.name, kinds));
  }
  if (spec.api === "google-generative-ai") {
    return (await listGemini(input, base)).slice(0, MAX_MODELS).map((m) => {
      const resolved = resolveCapabilities(kind, base, m.id, m.name, kinds);
      return {
        ...resolved,
        ...(m.context ? { contextWindow: m.context } : {}),
        ...(m.output ? { maxOutputTokens: m.output } : {}),
      };
    });
  }
  return (await openAiList(input, base)).flatMap((item) => openAiModel(input, base, item));
}

export interface DetectedEndpoint {
  kind: "openai-chat" | "anthropic" | "tiny-ai-gateway";
  baseUrl: string;
  models: DiscoveredModel[];
}

const rank: Record<DiscoveryError["code"], number> = {
  key_rejected: 0,
  invalid: 1,
  unreachable: 2,
};

/**
 * Find out what answers at a URL: tiny-ai-gateway, or any server with an
 * OpenAI- or Anthropic-style model list. A gateway that lists no models yet
 * cannot be told apart and is reported as `openai-chat`.
 */
export async function detectEndpoint(
  input: Omit<DiscoverInput, "kind" | "headers" | "kinds"> & { baseUrl: string },
): Promise<DetectedEndpoint> {
  const base = trimSlash(input.baseUrl);
  const versioned = /\/v\d+[a-z]*$/i.test(base);
  const attempts: { kind: "openai-chat" | "anthropic"; baseUrl: string }[] = [
    { kind: "openai-chat", baseUrl: base },
    ...(versioned ? [] : [{ kind: "openai-chat" as const, baseUrl: `${base}/v1` }]),
    { kind: "anthropic", baseUrl: base.replace(/\/v1$/i, "") },
  ];
  let refused: DiscoveryError | undefined;
  for (const attempt of attempts) {
    try {
      if (attempt.kind === "anthropic") {
        return { ...attempt, models: await discoverModels({ ...input, ...attempt }) };
      }
      const list = await openAiList({ ...input, ...attempt }, attempt.baseUrl);
      return isTinyAiGatewayList(list)
        ? {
            kind: "tiny-ai-gateway",
            baseUrl: tinyAiGatewayRoot(attempt.baseUrl),
            models: list.flatMap(tinyAiGatewayModel),
          }
        : {
            ...attempt,
            models: list.flatMap((item) => openAiModel(attempt, attempt.baseUrl, item)),
          };
    } catch (error) {
      if (!(error instanceof DiscoveryError)) throw error;
      if (!refused || rank[error.code] < rank[refused.code]) refused = error;
    }
  }
  throw new DiscoveryError(
    refused?.code ?? "unreachable",
    `Couldn't find an OpenAI- or Anthropic-compatible model list at ${base}. ${refused?.message ?? ""}`.trim(),
  );
}

export interface ProviderTemplate {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string | null;
  aggregator?: boolean;
  keyless?: boolean;
  privateNetwork?: boolean;
}

export const PROVIDER_TEMPLATES: readonly ProviderTemplate[] = [
  { id: "anthropic", label: "Anthropic", kind: "anthropic", baseUrl: "https://api.anthropic.com" },
  { id: "openai", label: "OpenAI", kind: "openai-responses", baseUrl: "https://api.openai.com/v1" },
  {
    id: "gemini",
    label: "Gemini",
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai-chat",
    baseUrl: "https://openrouter.ai/api/v1",
    aggregator: true,
  },
  {
    id: "cloudflare-ai-gateway",
    label: "Cloudflare AI Gateway",
    kind: "cloudflare-ai-gateway",
    baseUrl: null,
    aggregator: true,
  },
  { id: "groq", label: "Groq", kind: "openai-chat", baseUrl: "https://api.groq.com/openai/v1" },
  { id: "deepseek", label: "DeepSeek", kind: "openai-chat", baseUrl: "https://api.deepseek.com" },
  { id: "mistral", label: "Mistral", kind: "openai-chat", baseUrl: "https://api.mistral.ai/v1" },
  {
    id: "together",
    label: "Together",
    kind: "openai-chat",
    baseUrl: "https://api.together.xyz/v1",
    aggregator: true,
  },
  { id: "zai", label: "z.ai", kind: "openai-chat", baseUrl: "https://api.z.ai/api/paas/v4" },
  {
    id: "zai-coding",
    label: "z.ai Coding Plan",
    kind: "openai-chat",
    baseUrl: "https://api.z.ai/api/coding/paas/v4",
  },
  {
    id: "tiny-ai-gateway",
    label: "tiny-ai-gateway",
    kind: "tiny-ai-gateway",
    baseUrl: "http://localhost:8080",
    aggregator: true,
    keyless: true,
    privateNetwork: true,
  },
  {
    id: "ollama",
    label: "Ollama",
    kind: "openai-chat",
    baseUrl: "http://localhost:11434/v1",
    keyless: true,
    privateNetwork: true,
  },
];
