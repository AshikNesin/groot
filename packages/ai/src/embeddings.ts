import type { Api, Model } from "@earendil-works/pi-ai";
import type { Models } from "@earendil-works/pi-ai/models";
import OpenAI from "openai";
import type { ProviderAccount } from "./config";
import { gatewayCustomBaseUrl, gatewayFrontDoor, gatewaySettings } from "./providers";

export interface EmbedOptions {
  /** Defaults to OpenAI's `text-embedding-3-small`, by the name the endpoint knows it under. */
  model?: string;
}

const DEFAULT_MODEL = "text-embedding-3-small";
const OPENAI_PREFIX = "openai/";

/** The OpenAI-style base URL and model name that serve embeddings beside a chat model. */
function embeddingTarget(
  account: ProviderAccount | undefined,
  model: Model<Api>,
  name: string | undefined,
): { baseURL: string; model: string } {
  if (account?.kind === "tiny-ai-gateway") {
    const root = model.api === "anthropic-messages" ? `${model.baseUrl}/v1` : model.baseUrl;
    return { baseURL: root, model: name ?? `${OPENAI_PREFIX}${DEFAULT_MODEL}` };
  }
  const settings = account?.kind === "cloudflare-ai-gateway" && gatewaySettings(account);
  if (account && settings) {
    const wanted = name ?? DEFAULT_MODEL;
    return {
      baseURL: gatewayCustomBaseUrl(gatewayFrontDoor(account), settings, { slug: "openai" }),
      model: wanted.startsWith(OPENAI_PREFIX) ? wanted.slice(OPENAI_PREFIX.length) : wanted,
    };
  }
  if (model.api === "openai-completions" || model.api === "openai-responses") {
    return { baseURL: model.baseUrl, model: name ?? DEFAULT_MODEL };
  }
  throw new Error(
    `embed() needs an OpenAI-compatible endpoint; "${model.provider}" speaks ${model.api}.`,
  );
}

/** Embed texts where the client's other calls go, with the same credential. */
export async function embedTexts(
  models: Models,
  chatModel: Model<Api>,
  account: ProviderAccount | undefined,
  input: string[],
  options: EmbedOptions,
): Promise<number[][]> {
  const target = embeddingTarget(account, chatModel, options.model);
  const resolved = await models.getAuth(chatModel);
  if (!resolved) throw new Error(`No API key for provider "${chatModel.provider}".`);
  const { apiKey, headers } = resolved.auth;
  const client = new OpenAI({
    // The SDK insists on a key; an account that signs in by header has none to give it.
    apiKey: apiKey ?? "unused",
    baseURL: target.baseURL,
    // Null, so the SDK does not take them from `process.env`.
    organization: null,
    project: null,
    ...(headers ? { defaultHeaders: headers } : {}),
  });
  const response = await client.embeddings.create({ model: target.model, input });
  return response.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}
