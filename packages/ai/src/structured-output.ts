import type { Api, AssistantMessage, Model } from "@earendil-works/pi-ai";
import type { z } from "zod";
import { errorText, lastSegment } from "./util";

/** Every provider takes 64 characters of this set; some refuse more. */
const MAX_TOOL_NAME = 64;

export function toolNameFor(name: string | undefined): string {
  return (name ?? "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, MAX_TOOL_NAME) || "extract_data";
}

/** Open models whose thinking mode refuses a forced tool. */
const REFUSES_FORCED_TOOL = /glm|deepseek|qwen|kimi|minimax|mimo/i;

/**
 * Request options that make the model call `toolName`, or none when it would
 * refuse them. Anthropic allows a forced tool only with thinking off, so a
 * Claude model that always thinks, or one nothing is known about, chooses for
 * itself; the prompt still asks for the tool, and a JSON answer is accepted.
 */
export function forcedToolOptions(
  model: Model<Api>,
  toolName: string,
  known: boolean,
): Record<string, unknown> {
  if (REFUSES_FORCED_TOOL.test(model.id)) return {};
  const claude = model.api === "anthropic-messages" || /claude/i.test(lastSegment(model.id));
  if (claude && (!known || model.thinkingLevelMap?.off === null)) return {};
  switch (model.api) {
    case "anthropic-messages":
      return { toolChoice: { type: "tool", name: toolName }, thinkingEnabled: false };
    case "openai-completions":
      return { toolChoice: { type: "function", function: { name: toolName } } };
    case "openai-responses":
      return { toolChoice: { type: "function", name: toolName } };
    case "google-generative-ai":
      return { toolChoice: "any" };
    default:
      return {};
  }
}

/** The JSON in a text answer: a fenced block, the whole text, or its first balanced object. */
function extractJsonPayload(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return trimmed;
  const fence = trimmed.match(/```(?:json)?\s*\n([\s\S]*?)\n?```/);
  if (fence) return fence[1]!.trim();
  const start = trimmed.indexOf("{");
  if (start === -1) return trimmed;
  let depth = 0;
  let inString = false;
  for (let i = start; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return trimmed.slice(start, i + 1);
  }
  return trimmed;
}

/** The validated object in a response: the tool call's arguments, or JSON the model wrote as text. */
export function readStructuredOutput<T>(
  response: AssistantMessage,
  toolName: string,
  schema: z.ZodType<T>,
): T {
  const cutOff = response.stopReason === "length" ? " The answer was cut off at maxTokens." : "";
  const validate = (value: unknown, what: string): T => {
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    throw new Error(`${what} failed schema validation: ${parsed.error.message}${cutOff}`);
  };

  const calls = response.content.filter((block) => block.type === "toolCall");
  const call = calls.find(({ name }) => name === toolName) ?? calls[0];
  if (call) {
    if (call.argumentsError) {
      throw new Error(`AI returned invalid tool arguments: ${call.argumentsError}${cutOff}`);
    }
    return validate(call.arguments, "AI output");
  }

  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  if (!text) {
    throw new Error(
      "AI did not return a tool call. The model may not support tool calling, " +
        `or the prompt did not trigger structured output.${cutOff}`,
    );
  }
  let candidate: unknown;
  try {
    candidate = JSON.parse(extractJsonPayload(text));
  } catch (error) {
    throw new Error(
      `AI did not return a tool call, and its text is not JSON: ${errorText(error)}${cutOff}`,
      { cause: error },
    );
  }
  return validate(candidate, "AI text output");
}
