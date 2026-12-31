import type { ProviderKind } from "./config";
import { anthropicCompat, resolveCapabilities, type DiscoveredModel } from "./discovery-catalog";
import type { ExtraKinds } from "./kinds";
import { tinyAiGatewayApi } from "./tiny-ai-gateway";
import { parseJsonObject } from "./util";

/**
 * Part of model discovery (`@groot/ai/discovery`), which holds the model
 * catalogs of a dozen providers. Only `discovery.ts` and its siblings import
 * this module, so a request never loads them.
 */

/** Reading a provider's own model list: Anthropic's, Gemini's, and the OpenAI shape the rest share. */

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
export const MAX_MODELS = 5_000;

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

export async function listAnthropic(input: DiscoverInput, base: string) {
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

export async function openAiList(
  input: DiscoverInput,
  base: string,
): Promise<Record<string, unknown>[]> {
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

export function openAiModel(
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
export function listedTinyAiGatewayModel(item: Record<string, unknown>): DiscoveredModel[] {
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

export async function listGemini(input: DiscoverInput, base: string) {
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
