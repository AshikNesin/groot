import type {
  Api,
  AssistantMessage,
  Message,
  Model,
  ProviderStreams,
  SimpleStreamOptions,
  StreamOptions,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import { AssistantMessageEventStream } from "@earendil-works/pi-ai/utils/event-stream";
import { errorText } from "./util";

const ASSISTANT_REASONING_FIELDS = ["reasoning_content", "reasoning", "reasoning_text"] as const;
const MAX_TOOL_VALIDATION_RETRIES = 2;

const STRICT_PROVIDER_SLUGS = new Set([
  "groq",
  "cerebras",
  "openai",
  "mistral",
  "xai",
  "grok",
  "anthropic",
  "google-ai-studio",
]);

const REASONING_REPLAY_FORMATS = new Set([
  "deepseek",
  "zai",
  "openrouter",
  "qwen",
  "qwen-chat-template",
  "chat-template",
  "baseten",
  "ant-ling",
]);

const UNDECLARED_TOOL_PATTERNS = [
  /attempted to call tool ['"`]?([a-zA-Z0-9_.:-]+)['"`]? which was not in request\.tools/i,
  /tool ['"`]?([a-zA-Z0-9_.:-]+)['"`]? (?:is )?not (?:in|found in) (?:request\.tools|the (?:declared |available )?tools)/i,
];

const UNSUPPORTED_REASONING_PROPERTY_PATTERN =
  /property ['"`]?(?:reasoning_content|reasoning|reasoning_text)['"`]? is unsupported|unknown (?:field|property) ['"`]?(?:reasoning_content|reasoning|reasoning_text)['"`]?|extra inputs are not permitted.*(?:reasoning_content|reasoning|reasoning_text)/i;

function parsedUrl(raw: string): URL | undefined {
  if (!URL.canParse(raw)) return undefined;
  return new URL(raw);
}

function hostMatches(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`);
}

function pathSegments(url: URL | undefined): string[] {
  return url ? url.pathname.toLowerCase().split("/").filter(Boolean) : [];
}

function modelPrefix(id: string): string {
  const slash = id.indexOf("/");
  return slash > 0 ? id.slice(0, slash).toLowerCase() : "";
}

function isStrictAssistantSchemaTarget(
  model: Pick<Model<Api>, "provider" | "baseUrl" | "id">,
): boolean {
  const provider = model.provider.toLowerCase();
  if (STRICT_PROVIDER_SLUGS.has(provider)) return true;
  const url = parsedUrl(model.baseUrl);
  const host = url?.hostname.toLowerCase() ?? "";
  if (
    hostMatches(host, "groq.com") ||
    hostMatches(host, "cerebras.ai") ||
    host === "api.openai.com" ||
    hostMatches(host, "mistral.ai") ||
    hostMatches(host, "x.ai") ||
    host === "generativelanguage.googleapis.com" ||
    host === "api.anthropic.com"
  ) {
    return true;
  }
  const segments = pathSegments(url);
  if (segments.some((segment) => STRICT_PROVIDER_SLUGS.has(segment))) return true;
  if (
    hostMatches(host, "gateway.ai.cloudflare.com") &&
    STRICT_PROVIDER_SLUGS.has(modelPrefix(model.id))
  ) {
    return true;
  }
  return false;
}

function isReasoningReplayHost(model: Pick<Model<Api>, "provider" | "baseUrl" | "id">): boolean {
  const provider = model.provider.toLowerCase();
  if (
    provider === "deepseek" ||
    provider === "zai" ||
    provider === "zai-coding-cn" ||
    provider === "moonshotai" ||
    provider === "moonshotai-cn" ||
    provider === "kimi-coding" ||
    provider === "openrouter" ||
    provider === "opencode" ||
    provider === "opencode-go" ||
    provider === "fireworks" ||
    provider === "xiaomi" ||
    provider === "cloudflare-workers-ai"
  ) {
    return true;
  }
  const url = parsedUrl(model.baseUrl);
  const host = url?.hostname.toLowerCase() ?? "";
  if (
    hostMatches(host, "deepseek.com") ||
    hostMatches(host, "z.ai") ||
    hostMatches(host, "bigmodel.cn") ||
    hostMatches(host, "moonshot.ai") ||
    hostMatches(host, "moonshot.cn") ||
    hostMatches(host, "openrouter.ai") ||
    hostMatches(host, "fireworks.ai") ||
    hostMatches(host, "opencode.ai") ||
    hostMatches(host, "chutes.ai") ||
    host === "api.cloudflare.com" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  ) {
    return true;
  }
  const prefix = modelPrefix(model.id);
  return prefix === "deepseek" || prefix === "workers-ai";
}

function compatOf(model: Model<Api>): Record<string, unknown> | undefined {
  const compat = (model as { compat?: unknown }).compat;
  return typeof compat === "object" && compat !== null
    ? (compat as Record<string, unknown>)
    : undefined;
}

export function supportsAssistantReasoningFields(model: Model<Api>): boolean {
  if (!model.reasoning) return false;
  if (isStrictAssistantSchemaTarget(model)) return false;
  const compat = compatOf(model);
  if (compat?.requiresReasoningContentOnAssistantMessages === true) return true;
  if (
    typeof compat?.thinkingFormat === "string" &&
    REASONING_REPLAY_FORMATS.has(compat.thinkingFormat)
  ) {
    return true;
  }
  return isReasoningReplayHost(model);
}

function stripAssistantFields(
  message: Record<string, unknown>,
  stripDetails: boolean,
): Record<string, unknown> | undefined {
  let dirty = false;
  for (const field of ASSISTANT_REASONING_FIELDS) {
    if (field in message) {
      dirty = true;
      break;
    }
  }
  if (!dirty && stripDetails && "reasoning_details" in message) dirty = true;
  if (!dirty) return undefined;
  const cleaned: Record<string, unknown> = { ...message };
  for (const field of ASSISTANT_REASONING_FIELDS) delete cleaned[field];
  if (stripDetails) delete cleaned.reasoning_details;
  return cleaned;
}

export function sanitizeOpenAICompletionsPayload(
  model: Model<Api>,
  payload: unknown,
  options: { forceStripReasoning?: boolean } = {},
): unknown {
  if (model.api !== "openai-completions") return payload;
  if (!options.forceStripReasoning && supportsAssistantReasoningFields(model)) return payload;
  if (typeof payload !== "object" || payload === null) return payload;
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.messages)) return payload;
  const stripDetails = !model.reasoning || options.forceStripReasoning === true;
  let changed = false;
  const messages = record.messages.map((item) => {
    if (typeof item !== "object" || item === null) return item;
    const msg = item as Record<string, unknown>;
    if (msg.role !== "assistant") return item;
    const cleaned = stripAssistantFields(msg, stripDetails);
    if (!cleaned) return item;
    changed = true;
    return cleaned;
  });
  return changed ? { ...record, messages } : payload;
}

function extractUndeclaredToolName(errorMessage: string | undefined): string | undefined {
  if (!errorMessage) return undefined;
  for (const pattern of UNDECLARED_TOOL_PATTERNS) {
    const match = pattern.exec(errorMessage);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

function isUnsupportedReasoningFieldError(errorMessage: string | undefined): boolean {
  return Boolean(errorMessage && UNSUPPORTED_REASONING_PROPERTY_PATTERN.test(errorMessage));
}

function declaredToolNamesFromPayload(payload: unknown): string[] {
  if (typeof payload !== "object" || payload === null) return [];
  const tools = (payload as { tools?: unknown }).tools;
  if (!Array.isArray(tools)) return [];
  const names: string[] = [];
  for (const tool of tools) {
    if (typeof tool !== "object" || tool === null) continue;
    const entry = tool as { function?: { name?: unknown }; custom?: { name?: unknown } };
    const name =
      typeof entry.function?.name === "string"
        ? entry.function.name
        : typeof entry.custom?.name === "string"
          ? entry.custom.name
          : undefined;
    if (name) names.push(name);
  }
  return names;
}

function buildToolValidationCorrection(
  attemptedTool: string,
  declaredTools: readonly string[],
): string {
  const hasCallTool = declaredTools.includes("call_tool");
  const hasCodemode = declaredTools.includes("codemode");
  const hasFindTools = declaredTools.includes("find_tools");
  const listed = declaredTools.join(", ");
  if (hasCallTool || hasCodemode) {
    const bridge = [
      ...(hasCallTool ? [`call_tool({ "name": "${attemptedTool}", "arguments": { ... } })`] : []),
      ...(hasCodemode
        ? [`codemode (await tools.${attemptedTool.replace(/[^a-zA-Z0-9_$]/g, "_")}({ ... }))`]
        : []),
    ].join(" or ");
    const find = hasFindTools
      ? ` Use find_tools({ "query": "${attemptedTool}" }) first if you need its schema or to check whether it is available.`
      : "";
    return (
      `Tool call validation failed: "${attemptedTool}" is NOT in your direct tool list (${listed}). ` +
      `Never emit a direct tool call for "${attemptedTool}". ` +
      `Invoke cataloged tools only through ${bridge}.${find}`
    );
  }
  if (declaredTools.length > 0) {
    return (
      `Tool call validation failed: "${attemptedTool}" is not in the available tool list (${listed}). ` +
      `Only call tools from that list, or answer without calling "${attemptedTool}".`
    );
  }
  return `Tool call validation failed: no tools are declared for this turn. Answer directly without calling "${attemptedTool}".`;
}

function withCorrectionMessage(context: TranscriptContext, correction: string): TranscriptContext {
  const messages = [...context.messages];
  const last = messages.at(-1);
  if (last?.role === "user") {
    const content =
      typeof last.content === "string"
        ? `${last.content}\n\n${correction}`
        : [...last.content, { type: "text" as const, text: correction }];
    messages[messages.length - 1] = { ...last, content };
    return { ...context, messages };
  }
  const notice: Message = { role: "user", content: correction, timestamp: Date.now() };
  messages.push(notice);
  return { ...context, messages };
}

function emptyErrorMessage(model: Model<Api>, error: unknown, aborted: boolean): AssistantMessage {
  return {
    role: "assistant",
    content: [],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: aborted ? "aborted" : "error",
    errorMessage: errorText(error),
    timestamp: Date.now(),
  };
}

function runWithRecovery(
  invoke: (
    model: Model<Api>,
    context: TranscriptContext,
    options?: StreamOptions | SimpleStreamOptions,
  ) => AssistantMessageEventStream,
  model: Model<Api>,
  context: TranscriptContext,
  options?: StreamOptions | SimpleStreamOptions,
): AssistantMessageEventStream {
  const out = new AssistantMessageEventStream();
  void (async () => {
    let currentContext = context;
    let forceStripReasoning = false;
    let toolRetries = 0;
    try {
      for (;;) {
        let declaredTools: string[] = [];
        const callerOnPayload = options?.onPayload;
        const attemptOptions = {
          ...options,
          onPayload: async (payload: unknown, activeModel: Model<Api>) => {
            const next = callerOnPayload ? await callerOnPayload(payload, activeModel) : undefined;
            const sanitized = sanitizeOpenAICompletionsPayload(activeModel, next ?? payload, {
              forceStripReasoning,
            });
            declaredTools = declaredToolNamesFromPayload(sanitized);
            return sanitized;
          },
        };
        const inner = invoke(model, currentContext, attemptOptions);
        let emittedNonTerminal = false;
        let retry = false;
        for await (const event of inner) {
          if (
            event.type === "error" &&
            !emittedNonTerminal &&
            event.reason === "error" &&
            !options?.signal?.aborted
          ) {
            const message = event.error.errorMessage;
            if (!forceStripReasoning && isUnsupportedReasoningFieldError(message)) {
              forceStripReasoning = true;
              retry = true;
              break;
            }
            const attemptedTool = extractUndeclaredToolName(message);
            if (attemptedTool && toolRetries < MAX_TOOL_VALIDATION_RETRIES) {
              toolRetries++;
              currentContext = withCorrectionMessage(
                currentContext,
                buildToolValidationCorrection(attemptedTool, declaredTools),
              );
              retry = true;
              break;
            }
          }
          if (event.type !== "done" && event.type !== "error") emittedNonTerminal = true;
          out.push(event);
          if (event.type === "done" || event.type === "error") {
            out.end(event.type === "done" ? event.message : event.error);
            return;
          }
        }
        if (retry) continue;
        const final = await inner.result();
        out.end(final);
        return;
      }
    } catch (error) {
      const aborted = options?.signal?.aborted ?? false;
      const failed = emptyErrorMessage(model, error, aborted);
      out.push({ type: "error", reason: aborted ? "aborted" : "error", error: failed });
      out.end(failed);
    }
  })();
  return out;
}

export function wrapOpenAICompletionsApi(inner: ProviderStreams): ProviderStreams {
  return {
    stream: (model, context, options) => runWithRecovery(inner.stream, model, context, options),
    streamSimple: (model, context, options) =>
      runWithRecovery(inner.streamSimple, model, context, options),
  };
}
