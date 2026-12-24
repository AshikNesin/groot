import { contractRoutes } from "../contract-routes";
import { parseId, requireUser } from "../utils/controller.utils";
import * as apiKeyService from "./api-keys.service";
import * as oauthService from "./oauth.service";
import { mcpAccountContract } from "./mcp.schema";
import { issuerUrl, resourceUrl } from "./tokens";

/** Mount it behind `requireSession`, at `mcpAccountContract.base` under `/api/v1`. */
export default contractRoutes(mcpAccountContract, {
  server: async () => ({ url: resourceUrl(), issuer: issuerUrl() }),
  listKeys: ({ c }) => apiKeyService.listApiKeys({ userId: requireUser(c).userId }),
  createKey: ({ c, body }) =>
    apiKeyService.createApiKey({ userId: requireUser(c).userId, ...body }),
  deleteKey: ({ c, params }) =>
    apiKeyService.deleteApiKey({ userId: requireUser(c).userId, id: parseId(params.id) }),
  listConnections: ({ c }) => oauthService.listConnections({ userId: requireUser(c).userId }),
  deleteConnection: ({ c, params }) =>
    oauthService.deleteConnection({ userId: requireUser(c).userId, id: parseId(params.id) }),
  authorization: ({ c, params }) => {
    requireUser(c);
    return oauthService.getAuthorizationRequest({ id: params.id });
  },
  decide: async ({ c, params, body }) => {
    const { userId } = requireUser(c);
    const redirectTo = await oauthService.decideAuthorization({
      id: params.id,
      userId,
      approve: body.approve,
    });
    return { redirectTo };
  },
});
