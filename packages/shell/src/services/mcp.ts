import {
  type AuthorizationRequestView,
  type CreateApiKeyInput,
  mcpAccountContract,
} from "@groot/core/mcp/mcp.schema";
import { contractClient } from "@groot/shell/lib/contract-client";

/** The signed-in user's MCP API (`/api/v1/mcp`): endpoint, API keys, connected apps, consent. */
export const mcpAccountApi = contractClient(mcpAccountContract);

/** @deprecated Use `mcpAccountApi`, whose calls take `{ params, body }`. */
export const mcpService = {
  server: () => mcpAccountApi.server(),
  listKeys: () => mcpAccountApi.listKeys(),
  createKey: (input: CreateApiKeyInput) => mcpAccountApi.createKey({ body: input }),
  deleteKey: (id: number) => mcpAccountApi.deleteKey({ params: { id } }),
  listConnections: () => mcpAccountApi.listConnections(),
  deleteConnection: (id: number) => mcpAccountApi.deleteConnection({ params: { id } }),
  authorization: (id: string) => mcpAccountApi.authorization({ params: { id } }),
  decide: (id: string, approve: boolean) =>
    mcpAccountApi.decide({ params: { id }, body: { approve } }),
};

export type { AuthorizationRequestView };
