import type { Api, Context, Model } from "@earendil-works/pi-ai";
import { matchCapabilityRule, type CapabilityRule } from "./capabilities";
import { UnreadableInputError } from "./failure";

/** Why a model cannot read a document, or undefined when it can. */
function documentProblem(
  model: Model<Api>,
  mimeType: string,
  rules: CapabilityRule[] | undefined,
): string | undefined {
  const rule = matchCapabilityRule(model.id, rules);
  const reads = rule ? rule.nativeDocuments : model.api === "anthropic-messages";
  // pi-ai drops attachments for a model without image input.
  if (!reads || !model.input.includes("image")) {
    return "convert it to page images or text, or use a model that reads documents";
  }
  if (model.api === "openai-responses") {
    return "the Responses API takes it only as a file, which pi-ai cannot send; convert it to page images or text";
  }
  // pi-ai sends it as an `image_url` part. Gemini reads that; for any other
  // model the app has to vouch for it with a rule of its own.
  const vouched = rules?.some((own) => own.test.test(model.id));
  if (model.api === "openai-completions" && !vouched && !/gemini/i.test(model.id)) {
    return "Chat Completions carries images only; convert it to page images or text, or call the model on its own API";
  }
  if (model.api === "anthropic-messages" && mimeType !== "application/pdf") {
    return "Claude reads PDF documents only; send the text itself";
  }
  return undefined;
}

/**
 * Throw when the context holds a file the model cannot read. pi-ai would swap
 * an image for a placeholder and let the model answer about nothing; a provider
 * would answer a document with a bare 400.
 */
export function assertReadableAttachments(
  model: Model<Api>,
  context: Context,
  rules?: CapabilityRule[],
): void {
  for (const message of context.messages) {
    if (typeof message.content === "string") continue;
    for (const block of message.content) {
      if (block.type !== "image") continue;
      if (block.mimeType.startsWith("image/")) {
        if (model.input.includes("image")) continue;
        throw new UnreadableInputError(`Model "${model.id}" does not accept image attachments.`);
      }
      const problem = documentProblem(model, block.mimeType, rules);
      if (problem) {
        throw new UnreadableInputError(
          `Model "${model.id}" does not accept a native document (${block.mimeType}): ${problem}.`,
        );
      }
    }
  }
}
