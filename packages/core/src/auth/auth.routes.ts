import { contractRoutes } from "../contract-routes";
import { adminAuthMiddleware } from "../middlewares/admin-auth.middleware";
import { adminRateLimiter, authRateLimiter } from "../middlewares/rate-limit.middleware";
import { endSession, requireSession, startSession } from "../session";
import { requireUser } from "../utils/controller.utils";
import { authContract } from "./auth.schema";
import * as authService from "./auth.service";

const router = contractRoutes(authContract, {
  login: [
    authRateLimiter,
    async ({ c, body }) => startSession(c, await authService.authenticate(body)),
  ],

  // First-run setup: open only while no account exists, so a fresh deploy can
  // create its first user from the browser instead of via the admin API.
  setupStatus: async () => ({ needsSetup: !(await authService.hasAnyUser()) }),
  setup: [
    authRateLimiter,
    async ({ c, body }) => startSession(c, await authService.setupFirstUser(body)),
  ],

  logout: [
    requireSession,
    async ({ c }) => {
      await endSession(c);
      return { status: "logged out" };
    },
  ],
  me: [requireSession, ({ c }) => authService.getUserById({ userId: requireUser(c).userId })],

  // Admin-only user management (X-Admin-Auth-Key header). The rate limiter runs
  // first so every guess at the key is counted, whatever the key check decides.
  createUser: [adminRateLimiter, adminAuthMiddleware, ({ body }) => authService.createUser(body)],
  users: [adminRateLimiter, adminAuthMiddleware, () => authService.getAllUsers()],
});

export default router;
