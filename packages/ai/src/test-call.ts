import type {
  Api,
  ClassifierApi,
  ClassifierModel,
  FetchFunction,
  Model,
} from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import type { CredentialResolver, ModelConfig } from "./config";
import { buildProviders, chatModelRoute, type BuildProvidersOptions } from "./providers";
import { errorText } from "./util";

const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export interface TestResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

/** Send one short message, with a pixel when `image` is set, and say whether an answer came back. */
export async function testModelCall(
  models: { completeSimple: ReturnType<typeof createModels>["completeSimple"] },
  model: Model<Api>,
  options: { image?: boolean; timeoutMs?: number; fetch?: FetchFunction } = {},
): Promise<TestResult> {
  const started = Date.now();
  const signal = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  try {
    const reply = await models.completeSimple(
      options.image ? { ...model, input: ["text", "image"] } : model,
      {
        systemPrompt: "Answer with one word.",
        messages: [
          {
            role: "user",
            content: [
              ...(options.image
                ? [{ type: "image" as const, data: PIXEL, mimeType: "image/png" }]
                : []),
              { type: "text" as const, text: "Say OK." },
            ],
            timestamp: Date.now(),
          },
        ],
      },
      { maxTokens: 16, signal, ...(options.fetch ? { fetch: options.fetch } : {}) },
    );
    const latencyMs = Date.now() - started;
    if (reply.stopReason === "error" || reply.stopReason === "aborted") {
      return {
        ok: false,
        latencyMs,
        error: (reply.errorMessage ?? `The call ended: ${reply.stopReason}`).slice(0, 500),
      };
    }
    return { ok: true, latencyMs };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: errorText(error).slice(0, 500),
    };
  }
}

/** Ask a classifier one question and say whether it answered. */
export async function testClassifierCall(
  models: { classify: ReturnType<typeof createModels>["classify"] },
  model: ClassifierModel<ClassifierApi>,
  options: { timeoutMs?: number } = {},
): Promise<TestResult> {
  const started = Date.now();
  const signal = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  try {
    const result = await models.classify(
      model,
      {
        state: { message: "Say OK." },
        questions: {
          ok: {
            type: "bool",
            instructions: "Does the message ask for a short reply?",
            criteria: { true: "It does.", false: "It does not." },
          },
        },
      },
      { signal },
    );
    const latencyMs = Date.now() - started;
    if (result.stopReason !== "stop") {
      return {
        ok: false,
        latencyMs,
        error: (result.errorMessage ?? `The call ended: ${result.stopReason}`).slice(0, 500),
      };
    }
    if (!result.answers.ok) {
      return { ok: false, latencyMs, error: "The classifier gave no answer." };
    }
    return { ok: true, latencyMs };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: errorText(error).slice(0, 500),
    };
  }
}

/** `testModelCall` for a config that is not saved yet, on a registry of its own. */
export function testUnsavedModel(
  config: ModelConfig,
  credentials: CredentialResolver,
  providerId: string,
  upstreamId: string,
  options: { image?: boolean; fetch?: FetchFunction } & BuildProvidersOptions = {},
): Promise<TestResult> {
  const models = createModels();
  for (const provider of buildProviders(config, credentials, options)) models.setProvider(provider);
  const account = config.providers.find((p) => p.id === providerId);
  const route = account && chatModelRoute(account, upstreamId);
  const model = route && models.getModel(route.providerId, route.upstreamId);
  if (!model) return Promise.resolve({ ok: false, latencyMs: 0, error: "The model isn't set up." });
  return testModelCall(models, model, options);
}
