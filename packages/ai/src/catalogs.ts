import type { Api, ClassifierApi, ClassifierModel, Model } from "@earendil-works/pi-ai";
import { ANTHROPIC_MODELS } from "@earendil-works/pi-ai/providers/anthropic.models";
import { CLOUDFLARE_AI_GATEWAY_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-ai-gateway.models";
import { CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-workers-ai.models";

/**
 * The three pi-ai catalogs a provider is built from, by model id. Discovery
 * reads a dozen more, which stay in `discovery-catalog.ts` so a request never
 * loads them.
 */

export const ANTHROPIC_CATALOG = new Map(
  (Object.values(ANTHROPIC_MODELS) as Model<Api>[]).map((model) => [model.id, model]),
);

export const GATEWAY_CATALOG = new Map(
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

export const WORKERS_AI_CLASSIFIERS = new Map(
  (Object.values(CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS) as ClassifierModel<ClassifierApi>[]).map(
    (model) => [model.id, model],
  ),
);
