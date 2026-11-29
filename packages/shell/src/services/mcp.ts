import { apiClient } from "@groot/shell/lib/api";
import type {
  ApiKey,
  AuthorizationDecisionResult,
  AuthorizationRequestView,
  CreateApiKeyInput,
  CreatedApiKey,
  McpConnection,
  McpServerInfo,
} from "@groot/core/mcp/mcp.schema";

/** The signed-in user's MCP API (`/api/v1/mcp`): endpoint, API keys, connected apps, consent. */
export const mcpService = {
  server: () => apiClient.get<McpServerInfo>("/mcp/server"),
  listKeys: () => apiClient.get<ApiKey[]>("/mcp/keys"),
  createKey: (input: CreateApiKeyInput) => apiClient.post<CreatedApiKey>("/mcp/keys", input),
  deleteKey: (id: number) => apiClient.delete<void>(`/mcp/keys/${id}`),
  listConnections: () => apiClient.get<McpConnection[]>("/mcp/connections"),
  deleteConnection: (id: number) => apiClient.delete<void>(`/mcp/connections/${id}`),
  authorization: (id: string) =>
    apiClient.get<AuthorizationRequestView>(`/mcp/authorizations/${encodeURIComponent(id)}`),
  decide: (id: string, approve: boolean) =>
    apiClient.post<AuthorizationDecisionResult>(`/mcp/authorizations/${encodeURIComponent(id)}`, {
      approve,
    }),
};

export type { AuthorizationRequestView };
