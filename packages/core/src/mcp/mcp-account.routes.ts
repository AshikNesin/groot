import { Hono } from "hono";
import type { AppEnv } from "../types";
import { noContent, ok } from "../utils/api-response.utils";
import { parseBody, parseId, parseStringParam, requireUser } from "../utils/controller.utils";
import * as apiKeyService from "./api-keys.service";
import * as oauthService from "./oauth.service";
import {
  authorizationDecisionSchema,
  createApiKeySchema,
  type AuthorizationDecisionResult,
  type McpServerInfo,
} from "./mcp.schema";
import { issuerUrl, resourceUrl } from "./tokens";

/**
 * The signed-in user's side of MCP, mounted behind `requireSession` at
 * `/api/v1/mcp`: the endpoint's URL, API keys, connected apps, and the
 * answer to a pending OAuth authorization request (the consent page).
 */
const router = new Hono<AppEnv>();

router.get("/server", (c) => ok<McpServerInfo>(c, { url: resourceUrl(), issuer: issuerUrl() }));

router.get("/keys", async (c) => {
  const { userId } = requireUser(c);
  return ok(c, await apiKeyService.listApiKeys({ userId }));
});

router.post("/keys", async (c) => {
  const { userId } = requireUser(c);
  const payload = await parseBody(c, createApiKeySchema);
  return ok(c, await apiKeyService.createApiKey({ userId, ...payload }), 201);
});

router.delete("/keys/:id", async (c) => {
  const { userId } = requireUser(c);
  await apiKeyService.deleteApiKey({ userId, id: parseId(c.req.param("id")) });
  return noContent(c);
});

router.get("/connections", async (c) => {
  const { userId } = requireUser(c);
  return ok(c, await oauthService.listConnections({ userId }));
});

router.delete("/connections/:id", async (c) => {
  const { userId } = requireUser(c);
  await oauthService.deleteConnection({ userId, id: parseId(c.req.param("id")) });
  return noContent(c);
});

router.get("/authorizations/:id", async (c) => {
  requireUser(c);
  const id = parseStringParam(c.req.param("id"), "id");
  return ok(c, await oauthService.getAuthorizationRequest({ id }));
});

router.post("/authorizations/:id", async (c) => {
  const { userId } = requireUser(c);
  const id = parseStringParam(c.req.param("id"), "id");
  const { approve } = await parseBody(c, authorizationDecisionSchema);
  const redirectTo = await oauthService.decideAuthorization({ id, userId, approve });
  return ok<AuthorizationDecisionResult>(c, { redirectTo });
});

export default router;
