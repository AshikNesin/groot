import { z } from "zod";

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Parse text that must be a JSON object; throws when it is anything else. */
export const parseJsonObject = (text: string): Record<string, unknown> =>
  z.record(z.string(), z.unknown()).parse(JSON.parse(text));

export const trimSlash = (url: string): string => url.replace(/\/+$/, "");

/** The part of a gateway model name after its last `/`: `anthropic/claude-x` → `claude-x`. */
export const lastSegment = (modelId: string): string => modelId.slice(modelId.lastIndexOf("/") + 1);
