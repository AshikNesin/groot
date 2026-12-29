# AI Inference

LLM access through [`@earendil-works/pi-ai`](https://github.com/earendil-works/pi), with one provider layer for every groot app.

The package is `packages/ai` (`@groot/ai`). There are two ways in, and both describe a provider with the same `ProviderAccount` record:

- **`AIClient`**, for an app with one gateway: text, streaming, structured output with Zod, typed prompts and embeddings.
- **`buildProviders` and `createModelCatalog`**, for an app whose owner manages many accounts and models.

Import from the barrel (`@groot/ai`) or an entrypoint in `packages/ai/package.json`; no other deep path resolves. Model discovery is only at `@groot/ai/discovery`, because it holds the model catalogs of a dozen providers. `apps/web` does not depend on `@groot/ai` out of the box: add `"@groot/ai": "workspace:*"` to `apps/web/package.json` before importing it there. The reasons behind the design are in [ADR 0006](../adr/0006-one-ai-provider-layer.md).

## Basic usage

```typescript
import { AI, gatewayAccount } from "@groot/ai";
import { env } from "@groot/core/env";

const ai = new AI({
  account: gatewayAccount(env),
  model: env.DEFAULT_MODEL ?? "anthropic/claude-sonnet-5-5",
  appName: "my-app",
});

const text = await ai.complete("Translate 'hello world' to French.");

for await (const chunk of ai.stream("Write a short story...")) {
  process.stdout.write(chunk);
}
```

`AI` is an alias of `AIClient`. `gatewayAccount(env)` returns the tiny-ai-gateway account when `TINY_AIGW_BASE_URL` is set, else the Cloudflare AI Gateway one, which needs `CLOUDFLARE_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_GATEWAY_ID`; with neither it throws. The variables are listed in the [setup guide](../setup-guide.md).

On Node, `gatewayAccountOrTailnet` also [looks on the tailnet](#on-your-tailnet) when none of these is set.

Any other provider is a `providerAccount`:

```typescript
import { AI, providerAccount } from "@groot/ai";

const ai = new AI({
  account: providerAccount({
    kind: "openai-chat",
    baseUrl: "https://llm.example.com/v1",
    apiKey: () => key,
  }),
  model: "my-model",
});
```

`apiKey` is a function, called once per request. The package never stores or logs a key and reads nothing from `process.env`. Leave `apiKey` out for an endpoint without one.

## Provider kinds

| Kind                    | API                                                         | Default base URL                    |
| ----------------------- | ----------------------------------------------------------- | ----------------------------------- |
| `anthropic`             | Messages                                                    | `https://api.anthropic.com`         |
| `openai-chat`           | Chat Completions, for any compatible endpoint               | `https://api.openai.com/v1`         |
| `openai-responses`      | Responses                                                   | `https://api.openai.com/v1`         |
| `gemini`                | Google Generative AI                                        | Google's `v1beta`                   |
| `cloudflare-ai-gateway` | By model; `settings` hold `accountId` and `gatewayId`       | `https://gateway.ai.cloudflare.com` |
| `tiny-ai-gateway`       | Messages for Claude, Chat Completions for every other model | none                                |

An app adds its own through `kinds`, a record of `KindSpec` that `AIClient`, `buildProviders` and discovery all take. A kind with an `api` is built like a built-in one; a kind without is left for the app to register itself.

### tiny-ai-gateway

The base URL may be the gateway's root or end in `/v1`. Model names go out as written, so aliases and routes work. `appName` is sent as `X-App-Name` on every call, which puts the app on the gateway's usage page.

The key is optional. The gateway refuses a wrong key rather than fall back to knowing the caller by network, so an account without one sends no auth header at all.

An alias says nothing about the model behind it, so it goes to Chat Completions. For one that reaches Claude, pass `model: { upstreamId: "my-alias", compat: { api: "anthropic-messages" } }`; discovery sets that by itself.

#### On your tailnet

A gateway that [joined your tailnet](https://github.com/AshikNesin/tiny-ai-gateway#reach-it-over-your-tailnet) needs no configuration. In the Node entry:

```typescript
import { gatewayAccountOrTailnet } from "@groot/ai/node";

const account = await gatewayAccountOrTailnet(env, {
  appName: config.app.name,
  get: async (url, headers) => {
    const signal = AbortSignal.timeout(2_000);
    const response = await fetch(url, { headers, redirect: "error", signal });
    return { status: response.status, body: await response.text() };
  },
});
```

Env wins: the search runs only when no `TINY_AIGW_BASE_URL` or `CLOUDFLARE_*` gateway variable is set. The app name is kept on the account, so every client built on it sends `X-App-Name`. `gatewayAccount(env, { appName })` does the same without a search.

`findTailnetGateway({ appName, get })` is the search alone. It asks the Tailscale CLI for online machines named `tiny-ai-gateway` (or `tiny-ai-gateway-1`, …) and, where there is no CLI, as in a container, tries the MagicDNS name `tiny-ai-gateway`. It trusts only names of your own tailnet at Tailscale addresses, so another network's DNS cannot take the app's prompts. The result says whether the gateway is `keyless`; one that wants a key is reported but never used by itself.

`@groot/ai/node` runs only on Node, so lint rule R2 keeps it out of code that also runs on Workers.

### Cloudflare AI Gateway

Only `cf-aig-authorization` is sent; keep provider keys in the gateway with BYOK. `anthropic/` models use Cloudflare's native Anthropic endpoint, so PDFs, thinking and caching work.

## What is known of a model

The client looks a model up by name in pi-ai's Anthropic, OpenAI, Google and Cloudflare catalogs, with or without a `provider/` prefix. A model it does not find gets the kind's limits, image input by `getModelCapabilities`, and no reasoning unless it is Claude. Say what you know better:

```typescript
const ai = new AI({
  account,
  model: { upstreamId: "my-model", reasoning: true, contextWindow: 262_144 },
});
```

## Structured output (Zod)

```typescript
import { z } from "zod";

const person = await ai.generateObject({
  prompt: "Extract: John Doe is a 30-year-old software engineer.",
  schema: z.object({
    name: z.string(),
    age: z.number(),
    occupation: z.string().optional(),
  }),
});
// { name: "John Doe", age: 30, occupation: "software engineer" }
```

The model answers through a tool with the schema's shape, and the result is validated with Zod. The tool is forced where the model allows it. Models that refuse a forced tool choose for themselves: any model asked for `reasoning`, Claude models that always think or are not in the catalog, and the GLM, DeepSeek, Qwen, Kimi, MiniMax and MiMo families. A model that writes the JSON as text instead of calling the tool is read the same way.

The schema must be a `z.object`; anything else throws before a request is sent. Characters a tool name cannot hold become `_`. Pass `messages` instead of `prompt` for a multi-message input.

## Prompt tasks

`definePrompt` packages a task once (typed input → messages → typed output); `ai.execute` runs it:

```typescript
import { definePrompt } from "@groot/ai";

const extractPerson = definePrompt({
  name: "extract-person",
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ name: z.string(), age: z.number() }),
  getMessages: (input) => [
    { role: "system", content: "Extract person data from the text." },
    { role: "user", content: input.text },
  ],
});

const result = await ai.execute(extractPerson, { text: "Jane is 28." });

// Same prompt, different model on the same account:
const other = await ai.execute(
  extractPerson,
  { text: "Jane is 28." },
  { model: "anthropic/claude-haiku-5-5" },
);
```

Input is validated against `inputSchema` before anything is sent; output is validated against `outputSchema` before it's returned. `ai.withModel(id)` returns a client for another model on the same account.

## Fallback models

`withFallback` asks a list of models in order until one answers, and says which one did:

```typescript
import { ModelsFailedError, needsOwner, withFallback } from "@groot/ai";

const { output, model, failures } = await withFallback(
  ["anthropic/claude-haiku-5-5", "my-backup-model"],
  (model) => ai.execute(extractPerson, { text: "Jane is 28." }, { model }),
);
```

The next model is asked when the provider failed: no credits, a refused key, an unknown model, a rate limit, an outage, no connection, or a file the model cannot read. A bad request or an answer of the wrong shape ends it at the first model, because another provider would not fix it. Once a fallback has been asked, any failure moves on to the next. Pass `{ signal }` to stop when the caller gives up.

When none answers it throws `ModelsFailedError`. Its message names every model and why it failed, and `failures` holds the same as data: `{ model, kind, reason }`, with the provider's own words in `reason`. The package logs nothing, so log `failures`, which also come back with an answer. `needsOwner(kind)` picks the ones that last until somebody pays, or changes a key or a model name; tell the owner about those even when a fallback answered.

To give a model input it can read, make it inside the callback, for example a PDF's text for a text-only model. Throw `UnreadableInputError` there when that is not possible. The callback has to wait for the whole answer: a `stream` that fails halfway has already sent text.

`describeFailure(model, error)` reads the kind and reason of a single failed call.

## Files

Prompt messages (`messages` in `generateObject`, `getMessages` in a prompt task) accept text, image and file parts; `data` is base64, a `data:` URL, or bytes:

```typescript
const summary = await ai.generateObject({
  messages: [
    {
      role: "user",
      content: [
        { type: "text", text: "Summarize this document." },
        { type: "file", mimeType: "application/pdf", data: pdfBytes },
      ],
    },
  ],
  schema: z.object({ summary: z.string() }),
});
```

`complete` and `stream` take pi-ai's own content blocks instead (`{ type: "image", data, mimeType }` with base64 `data`).

A PDF reaches Claude as an Anthropic `document` block on every route. Outside Claude, pi-ai sends it the way it sends an image, which Gemini reads and OpenAI answers with a 400, so a GPT model gets no PDF on any route.

A file the model cannot read throws before anything is sent: an image for a model without image input, a document for a model without native documents, anything but a PDF for Claude, any document on `openai-responses`, where pi-ai cannot send one, and any document over Chat Completions except to Gemini. To decide first, for example whether to turn a PDF into page images, ask `getModelCapabilities(modelId)`. It matches the id against built-in rules, and an unknown id reports images only. `capabilityRules` in the client config are checked before the built-in ones, and also let a document through to a Chat Completions endpoint you know reads it as an image part.

## Reasoning, embeddings, escape hatch

```typescript
// Thinking/reasoning models
await ai.complete({ prompt: "Solve this…", reasoning: "high" });

const vectors = await ai.embed(["text one", "text two"]);

// The pi-ai registry and model when the client is too limiting
const { models, model } = ai.raw();
```

pi-ai clamps `reasoning` for a model whose thinking levels it knows (one with a `thinkingLevelMap`). Any other model gets it capped at `maxReasoningEffort(model.id)` (so `"max"` stays `"max"` on `kimi-k3`, and becomes `"xhigh"` on `cline-pass/glm-5.2` and `"high"` on an unknown id), and none at all when that model takes no effort control (`kimi-k2*`, `minimax*`, ...). `clampReasoningEffort(modelId, level)` is the same rule as a function.

`embed` uses the account's own endpoint and credential: `/v1/embeddings` on tiny-ai-gateway, the OpenAI endpoint of a Cloudflare gateway, or the base URL of an OpenAI-style account. Other kinds throw. `embeddingModel` in the config picks the model; the default is OpenAI's `text-embedding-3-small`.

## Many accounts: the model catalog

```typescript
import { buildProviders, createModelCatalog, createModels, type RoleSpecs } from "@groot/ai";

const registry = createModels();
for (const provider of buildProviders(config, credentials, { appName, kinds })) {
  registry.setProvider(provider);
}
const catalog = createModelCatalog(config, registry, ROLES);
```

`config` holds the app's `ProviderAccount` and `ModelRow` records and the model chosen for each role. `credentials.resolve(accountId, signal)` returns a key, once per request. `catalog.piModel(id)` gives the pi-ai model to call on `registry`, or to wrap in a client: `new AI({ models: registry, model })`.

Roles are the app's own. Each says what a chosen model may be (`accepts`, a chat model by default) and where to look when none is usable, in order:

```typescript
type Role = "assistant" | "title" | "vision";

const ROLES: RoleSpecs<Role> = {
  assistant: { fallback: [{ first: "chat" }] },
  title: { fallback: [{ context: "bot" }, { role: "assistant" }] },
  vision: { fallback: [{ first: "vision" }] },
};

catalog.forRole("title", { bot: modelId });
```

| Fallback             | Finds                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `{ first: need }`    | The first enabled, available `chat`, `vision` or `classifier` model, by account, then name |
| `{ context: "bot" }` | The chat model whose id the caller passes to `forRole` under that name                     |
| `{ setting: role }`  | The model chosen for another role, without that role's fallbacks                           |
| `{ role: role }`     | Whatever another role resolves to                                                          |

`testModelCall`, `testClassifierCall` and `testUnsavedModel` send one short request and say whether an answer came back.

## Discovery

`@groot/ai/discovery` lists an account's models (`discoverModels`), finds out what answers at a URL (`detectEndpoint`) and has templates for common providers (`PROVIDER_TEMPLATES`). The app passes its own `get`, so it decides which addresses may be asked.

`detectEndpoint` recognises tiny-ai-gateway by how it describes its models. One that lists no models yet cannot be told from another OpenAI-style server and is reported as `openai-chat`.

## Testing code that calls the client

`createFauxAI` from `@groot/ai/testing` is a client on pi-ai's faux provider. It answers with scripted messages through the path a real provider takes, so tool-call extraction, stop reasons, streaming and the reasoning cap all run without a network:

```typescript
import { createFauxAI, fauxAssistantMessage, fauxToolCall } from "@groot/ai/testing";

const { ai, setResponses } = createFauxAI({ models: [{ id: "my-model", reasoning: true }] });

setResponses([fauxAssistantMessage(fauxToolCall("extract_data", { name: "Jane", age: 28 }))]);
await ai.generateObject({ prompt: "Jane is 28.", schema }); // { name: "Jane", age: 28 }
```

A response can also be a function of `(transcript, options, state, model)` to check what the client sent; `fauxAssistantMessage([], { stopReason: "error", errorMessage })` scripts a provider failure. The file checks go by model id here too, so name the faux model after a real one (`claude-sonnet-5-5`) to test a PDF prompt. `tests/server/ai/client.test.ts` covers the client this way, and over a stubbed `fetch` for the request bodies.
