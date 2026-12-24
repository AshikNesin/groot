import type { Hono } from "hono";
import { findTargetHandler, isMiddleware } from "hono/utils/handler";
import { adminAuthMiddleware } from "./middlewares/admin-auth.middleware";
import { requireAdmin, requireSession } from "./session";

type RouteTable = Pick<Hono, "routes">;
type RouteEntry = RouteTable["routes"][number];

/** What refuses a caller nobody has signed in. */
const GUARDS = new Set<unknown>([requireSession, requireAdmin, adminAuthMiddleware]);

const isGuard = ({ handler }: RouteEntry) => GUARDS.has(findTargetHandler(handler));

const nameOf = ({ method, path }: RouteEntry) => `${method} ${path}`;

/** Whether `guard` runs for every request that `route` matches. Says no when it cannot tell. */
const covers = (guard: RouteEntry, route: RouteEntry) =>
  (guard.method === "ALL" || guard.method === route.method) &&
  (guard.path === route.path ||
    (guard.path.endsWith("/*") && `${route.path}/`.startsWith(guard.path.slice(0, -1))));

/**
 * The routes of `router` that answer a caller who is not signed in, as
 * `METHOD /pattern`: those with no guard before them. It reads the route table
 * and sends no request, so a wildcard or a pattern such as `:year{[0-9]{4}}`
 * counts like any other route. Middleware with no guard before it counts too,
 * because it can answer. The exception takes `next` and has a guard after it on
 * the same route, as a rate limiter does.
 */
export function openRoutes({ routes }: RouteTable): string[] {
  const open = routes.filter((route, index) => {
    const behindGuard = routes.slice(0, index + 1).some((r) => isGuard(r) && covers(r, route));
    const beforeGuard = () =>
      isMiddleware(findTargetHandler(route.handler)) &&
      routes.slice(index).some((later) => isGuard(later) && nameOf(later) === nameOf(route));
    return !behindGuard && !beforeGuard();
  });
  return [...new Set(open.map(nameOf))];
}
