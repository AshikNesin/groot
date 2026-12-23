import type { ModelConfig, ModelRow, ProviderAccount } from "@groot/ai";

export const account = (
  overrides: Partial<ProviderAccount> & Pick<ProviderAccount, "id" | "kind">,
): ProviderAccount => ({
  name: overrides.id,
  baseUrl: null,
  hasCredential: true,
  viaProviderId: null,
  settings: {},
  enabled: true,
  status: "ok",
  statusDetail: null,
  ...overrides,
});

export const row = (
  overrides: Partial<ModelRow> & Pick<ModelRow, "id" | "providerId">,
): ModelRow => ({
  upstreamId: overrides.id,
  name: overrides.id,
  type: "chat",
  enabled: true,
  contextWindow: 100_000,
  maxOutputTokens: 8_000,
  imageInput: false,
  reasoning: false,
  compat: null,
  missing: false,
  ...overrides,
});

export const configOf = (provider: ProviderAccount, ...models: ModelRow[]): ModelConfig => ({
  providers: [provider],
  models,
  roles: {},
});

function sse(events: string[]): Response {
  return new Response(events.join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

type Delta = Record<string, unknown>;

function openAiSse(deltas: Delta[], finish: string): Response {
  const chunk = (delta: Delta, finish_reason: string | null) =>
    `data: ${JSON.stringify({
      id: "chatcmpl-1",
      object: "chat.completion.chunk",
      created: 1,
      model: "test",
      choices: [{ index: 0, delta, finish_reason }],
    })}\n\n`;
  return sse([...deltas.map((d) => chunk(d, null)), chunk({}, finish), "data: [DONE]\n\n"]);
}

/** A chat completions answer, with the model's reasoning when given. */
export const openAiText = (text: string, reasoning?: string): Response =>
  openAiSse(
    [
      ...(reasoning ? [{ role: "assistant", reasoning_content: reasoning }] : []),
      { content: text },
    ],
    "stop",
  );

export const openAiToolCall = (name: string, args: unknown): Response =>
  openAiSse(
    [
      {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: "c1",
            type: "function",
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      },
    ],
    "tool_calls",
  );

function anthropicSse(start: unknown, delta: unknown, stopReason: string): Response {
  const event = (type: string, data: object) =>
    `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return sse([
    event("message_start", {
      message: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "test",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    }),
    event("content_block_start", { index: 0, content_block: start }),
    event("content_block_delta", { index: 0, delta }),
    event("content_block_stop", { index: 0 }),
    event("message_delta", {
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: 1 },
    }),
    event("message_stop", {}),
  ]);
}

/** A Messages API answer in text. */
export const anthropicText = (text: string): Response =>
  anthropicSse({ type: "text", text: "" }, { type: "text_delta", text }, "end_turn");

/** A Messages API answer that calls a tool. */
export const anthropicToolCall = (name: string, args: unknown): Response =>
  anthropicSse(
    { type: "tool_use", id: "t1", name, input: {} },
    { type: "input_json_delta", partial_json: JSON.stringify(args) },
    "tool_use",
  );

export interface SentRequest {
  url: string;
  headers: Headers;
  // Asserted on by path; each provider's body has its own shape.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

/** A `fetch` that records each request and answers with the next response, the last one repeating. */
export function recordingFetch(...answers: (() => Response)[]) {
  const sent: SentRequest[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : undefined;
    const body = init?.body ?? (request ? await request.text() : "null");
    sent.push({
      url: request ? request.url : String(input),
      headers: new Headers(init?.headers ?? request?.headers),
      body: JSON.parse(String(body)),
    });
    return answers[Math.min(sent.length, answers.length) - 1]!();
  };
  return { sent, fetch };
}
