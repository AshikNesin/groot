import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import {
  AI,
  definePrompt,
  describeFailure,
  gatewayAccount,
  ModelsFailedError,
  needsOwner,
  UnreadableInputError,
  withFallback,
} from "@groot/ai";
import { anthropicToolCall, openAiToolCall } from "./fixtures";

/** The real client against a stubbed gateway, so the errors are the ones pi-ai reports. */

const CLAUDE = "anthropic/claude-haiku-5-5";
const BACKUP = "fireworks-deepseek-v4p1-flash-latest";
const ANSWER = { name: "Jane" };

const ai = new AI({
  account: gatewayAccount({ TINY_AIGW_BASE_URL: "https://aigw.example.com" }),
  model: CLAUDE,
});
const prompt = definePrompt({
  name: "person",
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ name: z.string() }),
  getMessages: ({ text }) => [{ role: "user", content: text }],
});
const ask = (model: string) => ai.execute(prompt, { text: "Jane is 28." }, { model });

const refuse = (status: number, type: string, message: string) => () =>
  Response.json({ type: "error", error: { type, message } }, { status });
const NO_CREDITS = refuse(
  400,
  "invalid_request_error",
  "Your credit balance is too low to access the Anthropic API.",
);
const DOWN = refuse(503, "api_error", "Upstream is down");

/** Answer each model its own way, and record which were asked. */
function stubGateway(models: Record<string, () => Response>): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (_url: string | URL, init: RequestInit) => {
    const { model } = JSON.parse(init.body as string) as { model: string };
    asked.push(model);
    return models[model]!();
  });
  return asked;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("withFallback", () => {
  it("asks only the first model while it answers", async () => {
    const asked = stubGateway({ [CLAUDE]: () => anthropicToolCall("person", ANSWER) });

    expect(await withFallback([CLAUDE, BACKUP], ask)).toEqual({
      output: ANSWER,
      model: CLAUDE,
      failures: [],
    });
    expect(asked).toEqual([CLAUDE]);
  });

  it.each([
    ["billing", "no credits", NO_CREDITS],
    ["billing", "payment required", refuse(402, "billing_error", "Pay first")],
    ["auth", "a refused key", refuse(401, "authentication_error", "invalid x-api-key")],
    ["auth", "a model the key may not use", refuse(403, "permission_error", "not allowed")],
    ["missing", "an unknown model", refuse(404, "not_found_error", "no such model")],
    ["rate_limit", "a rate limit", refuse(429, "rate_limit_error", "Too many requests")],
    ["outage", "a server error", refuse(500, "api_error", "Internal server error")],
    ["outage", "an overloaded provider", refuse(529, "overloaded_error", "Overloaded")],
    [
      "outage",
      "an error inside the stream",
      () =>
        new Response(
          `event: error\ndata: ${JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })}\n\n`,
          { headers: { "content-type": "text/event-stream" } },
        ),
    ],
    [
      "network",
      "no connection",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("reports %s and asks the next model on %s", async (kind, _, fail) => {
    const asked = stubGateway({ [CLAUDE]: fail, [BACKUP]: () => openAiToolCall("person", ANSWER) });

    expect(await withFallback([CLAUDE, BACKUP], ask)).toMatchObject({
      output: ANSWER,
      model: BACKUP,
      failures: [{ model: CLAUDE, kind }],
    });
    expect(asked).toEqual([CLAUDE, BACKUP]);
  });

  it("names every model and its reason when all fail, asking each once", async () => {
    const asked = stubGateway({ [CLAUDE]: NO_CREDITS, [BACKUP]: DOWN });

    const error = await withFallback([CLAUDE, BACKUP, CLAUDE], ask).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ModelsFailedError);
    expect(error).toMatchObject({
      message:
        `Every AI model failed. ${CLAUDE}: out of credits (Your credit balance is too low to ` +
        `access the Anthropic API); ${BACKUP}: provider error (Upstream is down)`,
      failures: [
        { model: CLAUDE, kind: "billing" },
        { model: BACKUP, kind: "outage" },
      ],
    });
    expect(asked).toEqual([CLAUDE, BACKUP]);
  });

  it("does not ask another model about a bad request or an answer of the wrong shape", async () => {
    const bad = stubGateway({
      [CLAUDE]: refuse(400, "invalid_request_error", "messages: too long"),
    });
    await expect(withFallback([CLAUDE, BACKUP], ask)).rejects.toThrow("The AI model failed.");
    expect(bad).toEqual([CLAUDE]);

    const wrong = stubGateway({ [CLAUDE]: () => anthropicToolCall("person", { name: 7 }) });
    await expect(withFallback([CLAUDE, BACKUP], ask)).rejects.toThrow("failed schema validation");
    expect(wrong).toEqual([CLAUDE]);
  });

  it("goes past a model that cannot read the file", async () => {
    const asked = stubGateway({ [CLAUDE]: () => anthropicToolCall("extract_data", ANSWER) });
    const image = { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" } as const;

    const result = await withFallback(["deepseek-v4-pro", CLAUDE], (model) =>
      ai.withModel(model).generateObject({ prompt: [image], schema: prompt.outputSchema }),
    );

    expect(result).toMatchObject({ model: CLAUDE, failures: [{ kind: "unreadable" }] });
    expect(asked).toEqual([CLAUDE]);
  });

  it("asks no other model once the caller gave up", async () => {
    const caller = new AbortController();
    const asked = stubGateway({
      [CLAUDE]: () => {
        caller.abort();
        return DOWN();
      },
    });

    const { signal } = caller;
    const call = withFallback(
      [CLAUDE, BACKUP],
      (model) => ai.execute(prompt, { text: "Jane" }, { model, signal }),
      { signal },
    );

    await expect(call).rejects.not.toBeInstanceOf(ModelsFailedError);
    expect(asked).toEqual([CLAUDE]);
  });
});

describe("describeFailure", () => {
  it("does not take a billing word for a billing failure when no provider answered", () => {
    expect(describeFailure("m", new Error("No billing address in the input")).kind).toBe("other");
  });

  it("keeps an app's own reason for input it could not convert", () => {
    expect(describeFailure("m", new UnreadableInputError("a scan has no text"))).toEqual({
      model: "m",
      kind: "unreadable",
      reason: "a scan has no text",
    });
  });

  it("singles out what only the owner can fix", () => {
    const kinds = ["billing", "auth", "missing", "rate_limit", "outage", "network"] as const;
    expect(kinds.filter(needsOwner)).toEqual(["billing", "auth", "missing"]);
  });
});
