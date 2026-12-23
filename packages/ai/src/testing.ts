import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxProvider,
  type FauxProviderHandle,
  type RegisterFauxProviderOptions,
} from "@earendil-works/pi-ai/providers/faux";
import { AIClient } from "./client";

/**
 * A client on pi-ai's faux provider, which answers with scripted messages
 * through the path a real provider takes, so tool-call extraction, stop
 * reasons, streaming and reasoning options all run for real.
 *
 * ```ts
 * const { ai, setResponses } = createFauxAI({ models: [{ id: "my-model" }] });
 * setResponses([fauxAssistantMessage(fauxToolCall("extract_data", { name: "Jo" }))]);
 * await ai.generateObject({ prompt: "…", schema });
 * ```
 *
 * `ai` uses the first model; `ai.withModel(id)` another of them. A response
 * step can be a function of `(context, options, state, model)`, to check what
 * the client sent.
 */
export function createFauxAI(
  options?: RegisterFauxProviderOptions,
): FauxProviderHandle & { ai: AIClient } {
  const faux = fauxProvider(options);
  const models = createModels();
  models.setProvider(faux.provider);
  return { ...faux, ai: new AIClient({ models, model: faux.getModel() }) };
}

export {
  fauxAssistantMessage,
  fauxProvider,
  fauxText,
  fauxThinking,
  fauxToolCall,
  type FauxProviderHandle,
  type FauxResponseStep,
  type RegisterFauxProviderOptions,
} from "@earendil-works/pi-ai/providers/faux";
