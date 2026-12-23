import type { Api, ClassifierApi, ClassifierModel, Model } from "@earendil-works/pi-ai";
import type { Models } from "@earendil-works/pi-ai/models";
import type {
  ModelConfig,
  ModelRow,
  ProviderAccount,
  ProviderKind,
  ProviderStatus,
} from "./config";
import { chatModelRoute, classifierProviderId } from "./providers";

export type ModelUnavailableReason = "disabled" | "locked" | "missing" | "provider_failing";

export interface CatalogModel {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  providerKind: ProviderKind;
  upstreamId: string;
  type: "chat" | "classifier";
  contextWindow: number;
  maxOutputTokens: number;
  vision: boolean;
  reasoning: boolean;
  enabled: boolean;
  available: boolean;
  unavailableReason?: ModelUnavailableReason;
}

export interface ProviderSummary {
  id: string;
  name: string;
  kind: ProviderKind;
  status: ProviderStatus;
  statusDetail?: string;
  enabled: boolean;
  modelCount: number;
}

export interface ModelRoute {
  providerId: string;
  upstreamId: string;
}

/** What a role can ask of a model: any chat model, one that sees images, or a classifier. */
export type ModelNeed = "chat" | "vision" | "classifier";

/** Where a role looks when no usable model is chosen for it. */
export type RoleFallback<Role extends string = string> =
  /** The first enabled, available model that meets the need, by account name then model name. */
  | { first: ModelNeed }
  /** The model whose id the caller passes to `forRole` under this name. */
  | { context: string }
  /** The model chosen for another role, but not that role's own fallbacks. */
  | { setting: Role }
  /** Whatever another role resolves to, its fallbacks included. */
  | { role: Role };

export interface RoleSpec<Role extends string = string> {
  /** What a model chosen for the role may be. Defaults to `["chat"]`. */
  accepts?: readonly ModelNeed[];
  /** Tried in order; the first that finds a model wins. */
  fallback: readonly RoleFallback<Role>[];
}

export type RoleSpecs<Role extends string = string> = Readonly<Record<Role, RoleSpec<Role>>>;

export type CatalogModels = Pick<Models, "getModel" | "getModelOfType">;

export interface ModelCatalog<Role extends string = string> {
  list(filter?: { type?: CatalogModel["type"]; enabledOnly?: boolean }): CatalogModel[];
  get(id: string): CatalogModel | undefined;
  route(id: string): ModelRoute | undefined;
  piModel(id: string): Model<Api> | undefined;
  classifierModel(id: string): ClassifierModel<ClassifierApi> | undefined;
  /** The model for a role. `context` holds the ids its `{ context }` fallbacks name. */
  forRole(
    role: Role,
    context?: Readonly<Record<string, string | undefined>>,
  ): CatalogModel | undefined;
  /** Whether a usable model is chosen for the role itself. */
  roleIsSet(role: Role): boolean;
  providers(): ProviderSummary[];
  canAnswer(): boolean;
}

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

const MEETS: Record<ModelNeed, (model: CatalogModel) => boolean> = {
  chat: (model) => model.type === "chat",
  vision: (model) => model.type === "chat" && model.vision,
  classifier: (model) => model.type === "classifier",
};

function unavailableReason(
  account: ProviderAccount | undefined,
  row: ModelRow,
): ModelUnavailableReason | undefined {
  if (!account || !account.enabled) return "disabled";
  if (account.status === "locked") return "locked";
  if (account.status === "key_rejected" || account.status === "unreachable") {
    return "provider_failing";
  }
  if (row.missing) return "missing";
  return undefined;
}

export function createModelCatalog<Role extends string>(
  config: ModelConfig<NoInfer<Role>>,
  registry: CatalogModels,
  roles: RoleSpecs<Role>,
): ModelCatalog<Role> {
  const accounts = new Map(config.providers.map((account) => [account.id, account]));
  const toModel = (row: ModelRow): CatalogModel => {
    const account = accounts.get(row.providerId);
    const reason = unavailableReason(account, row);
    return {
      id: row.id,
      name: row.name,
      providerId: row.providerId,
      providerName: account?.name ?? row.providerId,
      providerKind: account?.kind ?? "openai-chat",
      upstreamId: row.upstreamId,
      type: row.type,
      contextWindow: row.contextWindow,
      maxOutputTokens: row.maxOutputTokens,
      vision: row.imageInput,
      reasoning: row.reasoning,
      enabled: row.enabled,
      available: reason === undefined,
      ...(reason ? { unavailableReason: reason } : {}),
    };
  };
  const sortedAccounts = [...config.providers].sort(byName);
  const all = sortedAccounts.flatMap((account) =>
    config.models
      .filter((row) => row.providerId === account.id)
      .map(toModel)
      .sort(byName),
  );
  const byId = new Map(all.map((model) => [model.id, model]));

  const route = (id: string): ModelRoute | undefined => {
    const model = byId.get(id);
    const account = model && accounts.get(model.providerId);
    if (!model?.available || !account) return undefined;
    return model.type === "classifier"
      ? { providerId: classifierProviderId(account.id), upstreamId: model.upstreamId }
      : chatModelRoute(account, model.upstreamId);
  };
  const first = (need: ModelNeed) => all.find((m) => m.enabled && m.available && MEETS[need](m));
  const usable = (id: string | undefined, accepts: readonly ModelNeed[] = ["chat"]) => {
    const model = id ? byId.get(id) : undefined;
    return model?.available && accepts.some((need) => MEETS[need](model)) ? model : undefined;
  };
  const chosen = (role: Role) => usable(config.roles[role], roles[role].accepts);

  const resolveRole = (
    role: Role,
    context: Readonly<Record<string, string | undefined>>,
    visited: ReadonlySet<Role>,
  ): CatalogModel | undefined => {
    if (visited.has(role)) return undefined;
    const seen = new Set(visited).add(role);
    const own = chosen(role);
    if (own) return own;
    for (const step of roles[role].fallback) {
      const found =
        "first" in step
          ? first(step.first)
          : "context" in step
            ? usable(context[step.context])
            : "setting" in step
              ? chosen(step.setting)
              : resolveRole(step.role, context, seen);
      if (found) return found;
    }
    return undefined;
  };

  return {
    list: (filter = {}) =>
      all.filter(
        (model) =>
          (!filter.type || model.type === filter.type) && (!filter.enabledOnly || model.enabled),
      ),
    get: (id) => byId.get(id),
    route,
    piModel(id) {
      const r = route(id);
      return r && byId.get(id)?.type === "chat"
        ? registry.getModel(r.providerId, r.upstreamId)
        : undefined;
    },
    classifierModel(id) {
      const r = route(id);
      return r && byId.get(id)?.type === "classifier"
        ? (registry.getModelOfType("classifier", r.providerId, r.upstreamId) as
            | ClassifierModel<ClassifierApi>
            | undefined)
        : undefined;
    },
    forRole: (role, context = {}) => resolveRole(role, context, new Set()),
    roleIsSet: (role) => chosen(role) !== undefined,
    providers: () =>
      sortedAccounts.map((account) => ({
        id: account.id,
        name: account.name,
        kind: account.kind,
        status: account.status,
        ...(account.statusDetail ? { statusDetail: account.statusDetail } : {}),
        enabled: account.enabled,
        modelCount: config.models.filter((row) => row.providerId === account.id).length,
      })),
    canAnswer: () => first("chat") !== undefined,
  };
}
