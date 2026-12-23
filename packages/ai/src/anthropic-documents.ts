import type {
  Api,
  Model,
  ProviderStreams,
  SimpleStreamOptions,
  StreamOptions,
} from "@earendil-works/pi-ai";

/**
 * PDFs on Claude. pi-ai carries every attachment as an `image` block, and
 * Anthropic answers 400 to an image whose media type is `application/pdf`: it
 * wants a `document` block. These rewrite the request body just before it is
 * sent. Drop them once pi-ai has document content of its own.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function rewriteBlock(block: unknown): unknown {
  if (!isRecord(block)) return block;
  if (block.type === "tool_result") {
    const content = rewriteBlocks(block.content);
    return content === block.content ? block : { ...block, content };
  }
  const { source } = block;
  return block.type === "image" &&
    isRecord(source) &&
    source.type === "base64" &&
    source.media_type === "application/pdf"
    ? { ...block, type: "document" }
    : block;
}

function rewriteBlocks(content: unknown): unknown {
  if (!Array.isArray(content)) return content;
  const next = content.map(rewriteBlock);
  return next.some((block, index) => block !== content[index]) ? next : content;
}

/** The payload with each PDF as a `document` block, or the same object when it has none. */
function rewriteAnthropicPdfPayload(payload: unknown): unknown {
  if (!isRecord(payload) || !Array.isArray(payload.messages)) return payload;
  let changed = false;
  const messages = payload.messages.map((message: unknown) => {
    if (!isRecord(message)) return message;
    const content = rewriteBlocks(message.content);
    if (content === message.content) return message;
    changed = true;
    return { ...message, content };
  });
  return changed ? { ...payload, messages } : payload;
}

function withPdfRewrite<T extends StreamOptions | SimpleStreamOptions>(options?: T): T {
  const callerOnPayload = options?.onPayload;
  return {
    ...options,
    onPayload: async (payload: unknown, model: Model<Api>) =>
      rewriteAnthropicPdfPayload((await callerOnPayload?.(payload, model)) ?? payload),
  } as T;
}

/** Wrap pi-ai's `anthropic-messages` API so PDFs reach Claude as documents. */
export function wrapAnthropicDocumentApi(inner: ProviderStreams): ProviderStreams {
  return {
    stream: (model, context, options) => inner.stream(model, context, withPdfRewrite(options)),
    streamSimple: (model, context, options) =>
      inner.streamSimple(model, context, withPdfRewrite(options)),
  };
}
