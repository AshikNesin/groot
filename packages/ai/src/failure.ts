/**
 * Why a model gave no answer. pi-ai reports a failed call as the text the
 * provider sent, so the status and the reason are read from there.
 */
export type FailureKind =
  /** Out of credits, or over a spending limit. */
  | "billing"
  /** The key is wrong, or may not use the model. */
  | "auth"
  /** The gateway or the provider has no such model. */
  | "missing"
  | "rate_limit"
  /** The provider is down or overloaded. */
  | "outage"
  /** No answer came back: refused connection, timeout, cut stream. */
  | "network"
  /** The model takes no input of this type. */
  | "unreadable"
  /** The request or the answer was wrong, not the provider. */
  | "other";

export interface ModelFailure {
  model: string;
  kind: FailureKind;
  /** The provider's own words, without the JSON around them. */
  reason: string;
}

const KIND_TEXT: Record<FailureKind, string> = {
  billing: "out of credits",
  auth: "access refused",
  missing: "model not available",
  rate_limit: "rate limited",
  outage: "provider error",
  network: "no connection",
  unreadable: "cannot read this",
  other: "failed",
};

/** Failures that stay until the owner pays, or changes a key or a model name. */
export const needsOwner = (kind: FailureKind): boolean =>
  kind === "billing" || kind === "auth" || kind === "missing";

/** The model takes no input of this type. An app throws it too, when it cannot convert its input for a model. */
export class UnreadableInputError extends Error {
  override name = "UnreadableInputError";
}

/** No model answered. The message names each one asked and why it failed. */
export class ModelsFailedError extends Error {
  override name = "ModelsFailedError";
  readonly failures: ModelFailure[];

  constructor(failures: ModelFailure[], options?: ErrorOptions) {
    const each = failures.map(
      ({ model, kind, reason }) => `${model}: ${KIND_TEXT[kind]} (${reason})`,
    );
    super(
      `${failures.length > 1 ? "Every AI model failed" : "The AI model failed"}. ${each.join("; ")}`,
      options,
    );
    this.failures = failures;
  }
}

/** Providers send "out of credits" as a 400, 402, 403, 412 or 429, so its words decide. */
const BILLING =
  /credit balance|out of credits|insufficient[ _](?:credits?|funds|balance|quota)|exceeded your current quota|payment required|\bbilling\b|billing_error|spend(?:ing)? limit|api usage limits/i;

const NETWORK =
  /connection error|fetch failed|network|timed? ?out|socket|terminated|stream ended|ECONN|ENOTFOUND|EAI_AGAIN|EPIPE/i;

/** The provider's error types, for one sent inside a stream that began with a 200. */
const TYPES: Record<string, FailureKind> = {
  billing_error: "billing",
  authentication_error: "auth",
  permission_error: "auth",
  not_found_error: "missing",
  rate_limit_error: "rate_limit",
  overloaded_error: "outage",
  api_error: "outage",
  timeout_error: "outage",
};

function kindOfStatus(status: number): FailureKind {
  if (status === 402) return "billing";
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "missing";
  if (status === 429) return "rate_limit";
  if (status === 408 || status >= 500) return "outage";
  return "other";
}

/** The error object in a message such as `400 {"type":"error","error":{…}}`. */
function errorBody(message: string): { type?: string; message?: string } | undefined {
  const start = message.indexOf("{");
  if (start === -1) return undefined;
  try {
    const parsed = JSON.parse(message.slice(start)) as Record<string, unknown>;
    if (typeof parsed.error === "string") return { message: parsed.error };
    const inner = (parsed.error ?? parsed) as Record<string, unknown>;
    return {
      ...(typeof inner.type === "string" && { type: inner.type }),
      ...(typeof inner.message === "string" && { message: inner.message }),
    };
  } catch {
    return undefined;
  }
}

/** Long enough for a provider's sentence, short enough for a notification. */
const MAX_REASON = 200;

/** Read why a call to `model` failed from what it threw. */
export function describeFailure(model: string, error: unknown): ModelFailure {
  const text = error instanceof Error ? error.message : String(error);
  if (error instanceof UnreadableInputError) return { model, kind: "unreadable", reason: text };

  const status = /^\d{3}\b/.exec(text)?.[0];
  const body = errorBody(text);
  const ofType = body?.type === undefined ? undefined : TYPES[body.type];
  // Callers put it in a sentence of their own.
  const said = (body?.message ?? text).trim().replace(/\.$/, "");
  const reason = said.length > MAX_REASON ? `${said.slice(0, MAX_REASON)}…` : said;

  let kind: FailureKind = "other";
  if (status !== undefined || ofType !== undefined) {
    kind = BILLING.test(text) ? "billing" : (ofType ?? kindOfStatus(Number(status)));
  } else if (NETWORK.test(text)) {
    kind = "network";
  }
  return { model, kind, reason };
}
