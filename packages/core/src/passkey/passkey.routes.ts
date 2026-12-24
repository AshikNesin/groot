import { contractRoutes } from "../contract-routes";
import { authRateLimiter } from "../middlewares/rate-limit.middleware";
import { requireSession, startSession } from "../session";
import { parseId, requireUser } from "../utils/controller.utils";
import { passkeyContract } from "./passkey.schema";
import * as passkeyService from "./passkey.service";

const router = contractRoutes(passkeyContract, {
  // Registration (signed in)
  registerOptions: [
    requireSession,
    ({ c }) => passkeyService.generateRegistrationOptions({ userId: requireUser(c).userId }),
  ],
  registerVerify: [
    requireSession,
    ({ c, body }) =>
      passkeyService.verifyRegistration({
        userId: requireUser(c).userId,
        response: body.response,
        credentialName: body.credentialName,
      }),
  ],

  // Login (public)
  loginOptions: [
    authRateLimiter,
    ({ body }) => passkeyService.generateAuthenticationOptions({ email: body.email }),
  ],
  loginVerify: [
    authRateLimiter,
    async ({ c, body }) =>
      startSession(c, await passkeyService.authenticatePasskey({ response: body.response })),
  ],

  // Management (signed in)
  list: [requireSession, ({ c }) => passkeyService.listPasskeys({ userId: requireUser(c).userId })],
  remove: [
    requireSession,
    ({ c, params }) =>
      passkeyService.deletePasskey({
        userId: requireUser(c).userId,
        passkeyId: parseId(params.id),
      }),
  ],
  rename: [
    requireSession,
    ({ c, params, body }) =>
      passkeyService.updatePasskeyName({
        userId: requireUser(c).userId,
        passkeyId: parseId(params.id),
        credentialName: body.credentialName,
      }),
  ],
});

export default router;
