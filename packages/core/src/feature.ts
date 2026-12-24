import type { McpServer } from "@modelcontextprotocol/server";
import type { Hono } from "hono";
import type { McpCaller } from "./mcp/mcp.routes";
import type { AppEnv } from "./types";

/**
 * Who may call a feature. `session` answers an anonymous caller `401`, and
 * `admin` also answers a signed-in caller who is not an admin `403`. `public`
 * adds no guard, so each of its routes checks its own caller.
 */
export type Access = "public" | "session" | "admin";

/** A `defineJob()` definition. Core cannot name its type, because `@groot/jobs` imports core. */
interface FeatureJob {
  readonly name: string;
  readonly handler: (job: never) => unknown;
}

/** MCP tools, from `defineTools()`. */
export interface ToolSet {
  readonly name: string;
  readonly register: (server: McpServer, caller: McpCaller) => void;
}

type FeatureSpec<J extends FeatureJob> = {
  /** Names the feature in a boot error. */
  name: string;
  /** From `defineJob()`. The app passes every feature's to `registerJobs()`. */
  jobs?: readonly J[];
  /** Any signed-in account may call them, or only an admin when `access` is `admin`. */
  tools?: ToolSet;
  /** Endpoints that any website may call (see `CreateAppOptions`). */
  openCorsPaths?: readonly string[];
} & (
  | {
      access: Access;
      /** Where `routes` is mounted under `/api/v1`: the `base` of the feature's contract. */
      base: `/${string}`;
      path?: never;
      routes: Hono<AppEnv>;
    }
  | {
      /** The session guard covers `/api/v1` only, so a feature outside it is public. */
      access: "public";
      base?: never;
      /** Where `routes` is mounted from the root, e.g. `/webhooks/stripe`. */
      path: `/${string}`;
      routes: Hono<AppEnv>;
    }
  | { access: Access; base?: never; path?: never; routes?: never }
);

/** A feature, from `defineFeature()`. */
export interface Feature<J extends FeatureJob = FeatureJob> {
  readonly name: string;
  readonly access: Access;
  /** `routes`, and where they are mounted from the root. */
  readonly mount?: { readonly path: string; readonly routes: Hono<AppEnv> };
  readonly jobs: readonly J[];
  readonly tools?: ToolSet;
  readonly openCorsPaths: readonly string[];
}

const pending = new Set<Feature | ToolSet>();
const listed = new Set<Feature>();

/**
 * Declare a feature in one place: who may call it, its routes, its jobs and its
 * MCP tools. List it in the app's `createApp({ features })` call, which applies
 * the guard and throws when a loaded feature is missing from the list.
 */
export function defineFeature<J extends FeatureJob = never>(spec: FeatureSpec<J>): Feature<J> {
  const { name, access, base, path, routes, jobs = [], tools, openCorsPaths = [] } = spec;
  const feature: Feature<J> = {
    name,
    access,
    mount: routes && { path: path ?? `/api/v1${base}`, routes },
    jobs,
    tools,
    openCorsPaths,
  };
  pending.add(feature);
  return feature;
}

/**
 * Declare a feature's MCP tools and pass them as its `tools`. `register` runs
 * once per request, so a tool that acts on the caller's own data closes over
 * `caller`. The boot fails when a loaded tool set is served by no `mcpFeature()`.
 */
export function defineTools(name: string, register: ToolSet["register"]): ToolSet {
  const tools: ToolSet = { name, register };
  pending.add(tools);
  return tools;
}

/** `mcpFeature()` calls this for the tools it serves. */
export function takeTools(features: readonly Feature[]): void {
  for (const { tools } of features) if (tools) pending.delete(tools);
}

/** `createApp()` calls this. Throws when a loaded feature or tool set is in no app of this process. */
export function takeFeatures(features: readonly Feature[]): void {
  for (const feature of features) {
    pending.delete(feature);
    listed.add(feature);
  }
  const left = [...pending];
  const missing = left.filter((part) => "access" in part).map((part) => part.name);
  if (missing.length > 0) {
    throw new Error(
      `Features are defined but not in the app: ${missing.join(", ")}. Add them to the \`features\` it passes to createApp().`,
    );
  }
  if (left.length > 0) {
    throw new Error(
      `MCP tools are defined but not served: ${left.map((part) => part.name).join(", ")}. Set them as the \`tools\` of a feature that the app passes to mcpFeature().`,
    );
  }
}

/** Every feature that an app of this process lists, for a test that checks them all. */
export function listedFeatures(): readonly Feature[] {
  return [...listed];
}
