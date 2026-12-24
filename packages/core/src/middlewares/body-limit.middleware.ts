import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { matchedRoutes } from "hono/route";
import { COMPOSED_HANDLER } from "hono/utils/constants";
import type { AppContext, Middleware } from "../types";

/**
 * Request body limits. `createApp()` caps every `/api/*` body at
 * `bodyLimitBytes` (1 MB) with `defaultBodyLimit`; a router whose routes take
 * bigger (or smaller) bodies declares its own with `routeBodyLimit`, and the
 * default steps aside for any request that one of those routes matches. The
 * route owns its limit, so it holds wherever the router is mounted.
 *
 * Both are Hono's `bodyLimit`: a declared `Content-Length` over the limit is
 * refused before the body is read, and a streamed (chunked) body is counted
 * as it arrives and refused as soon as it passes the limit.
 */

/**
 * The limits declared with `routeBodyLimit`, by middleware. A `WeakMap`, so a
 * limit lives as long as the middleware that holds it and is not shared
 * between apps in the process.
 */
const routeLimits = new WeakMap<MiddlewareHandler, RouteLimit>();

/** Options for `routeBodyLimit`. */
export interface RouteBodyLimitOptions {
  /**
   * Answers a body over the limit, in place of Hono's bare 413. Return a
   * response, or throw an `HttpError` (`Boom.entityTooLarge("Files can be up
   * to 25 MB.")`) so the app's error handler words it like any other refusal.
   */
  onError?: (c: AppContext) => Response | Promise<Response>;
}

/** A limit `routeBodyLimit` declared: its size and how it words a refusal. */
type RouteLimit = RouteBodyLimitOptions & { maxSize: number };

/**
 * A body limit for the routes it is registered on, in place of the app's
 * default: `router.post("/upload", routeBodyLimit(100 * 1024 * 1024), handler)`.
 */
export function routeBodyLimit(maxSize: number, options: RouteBodyLimitOptions = {}): Middleware {
  const middleware = bodyLimit({ maxSize, onError: options.onError });
  routeLimits.set(middleware, { maxSize, onError: options.onError });
  return middleware;
}

/** The limit a handler declared with `routeBodyLimit`, else `undefined`. */
function limitOf(handler: MiddlewareHandler): RouteLimit | undefined {
  // `app.route()` wraps a sub-app's handler when the sub-app has its own
  // `onError`; the original rides along under `COMPOSED_HANDLER`.
  const original = (handler as { [COMPOSED_HANDLER]?: MiddlewareHandler })[COMPOSED_HANDLER];
  return (
    routeLimits.get(handler) ?? (original !== undefined ? routeLimits.get(original) : undefined)
  );
}

/**
 * The app's body limit, for `/api/*` unless `skip` accepts the path.
 *
 * A request that matches a `routeBodyLimit` route is handed to that limit,
 * which keeps the route's own `onError` wording. Hono runs the matched
 * handlers in order, so that holds only when a route's limit comes before
 * any other route handler. A route *without* a limit that shares the path and
 * is registered first would answer before the limit ran, and nothing would
 * bound its body. For such a request this stays, as a ceiling at the largest
 * limit a matched route declared, worded by that route's `onError`.
 */
export function defaultBodyLimit(
  maxSize: number,
  /** @deprecated Give the route a `routeBodyLimit`. Removed in the next major. */
  skip?: (c: AppContext) => boolean,
): Middleware {
  const defaultLimit = bodyLimit({ maxSize });
  const middleware: Middleware = (c, next) => {
    if (skip?.(c)) return next();
    const handlers = matchedRoutes(c).map((route) => route.handler);
    // The route-level part of the request: every handler after this one, in
    // execution order. (The app's own middleware, this included, is registered
    // before any route, so its position is where the routes begin.)
    const routes = handlers.slice(handlers.indexOf(middleware) + 1);
    // A route's limit ahead of the first route handler bounds the body before
    // anything reads it, so the route owns the limit and this steps aside.
    if (routes.length > 0 && limitOf(routes[0]!) !== undefined) return next();

    // Otherwise no limit runs before a route handler may read the body. Keep
    // this one, at the largest limit a matched route declared, so a legitimate
    // big-body route still works where it overlaps an unguarded one, and its
    // refusal keeps the wording that route gave it.
    const declared = routes.map(limitOf).filter((limit) => limit !== undefined);
    const routeLimit = Math.max(-1, ...declared.map((limit) => limit.maxSize));
    if (routeLimit < 0) return defaultLimit(c, next);
    const worded = declared.find((limit) => limit.maxSize === routeLimit && limit.onError);
    return bodyLimit({ maxSize: routeLimit, onError: worded?.onError })(c, next);
  };
  return middleware;
}
