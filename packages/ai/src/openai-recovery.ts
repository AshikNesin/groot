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
import { sanitizeOpenAICompletionsPayload } from "./openai-compat";
import { errorText } from "./util";

/**
 * Retries an OpenAI-compatible call the provider refused for a reason the
 * caller can't act on: reasoning fields it rejects, or a call to a tool the
 * request never declared.
 */

const MAX_TOOL_VALIDATION_RETRIES = 2;

const UNDECLARED_TOOL_PATTERNS = [
  /attempted to call tool ['"`]?([a-zA-Z0-9_.:-]+)['"`]? which was not in request\.tools/i,
  /tool ['"`]?([a-zA-Z0-9_.:-]+)['"`]? (?:is )?not (?:in|found in) (?:request\.tools|the (?:declared |available )?tools)/i,
];

const UNSUPPORTED_REASONING_PROPERTY_PATTERN =
  /property ['"`]?(?:reasoning_content|reasoning|reasoning_text)['"`]? is unsupported|unknown (?:field|property) ['"`]?(?:reasoning_content|reasoning|reasoning_text)['"`]?|extra inputs are not permitted.*(?:reasoning_content|reasoning|reasoning_text)/i;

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
