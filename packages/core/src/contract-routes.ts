import { Hono } from "hono";
import { type ZodType, z } from "zod";
import type {
  Bytes,
  Contract,
  Endpoint,
  Endpoints,
  Json,
  Params,
  Parsed,
  Sendable,
} from "./contract";
import type { AppContext, AppEnv, Middleware } from "./types";
import { noContent, ok } from "./utils/api-response.utils";
import { parseBody, parseForm, parseQuery } from "./utils/controller.utils";

type Answer<R> = R extends Json<infer S> ? Sendable<z.input<S>> : R extends Bytes ? Response : void;

type Handler<E extends Endpoint> = (
  request: { c: AppContext } & Params<E, string> & Parsed<E>,
) => Promise<Answer<E["returns"]>>;

/** A handler, after any middleware of its own: `[uploadRateLimiter, handler]`. */
type Route<E extends Endpoint> = Handler<E> | [...Middleware[], Handler<E>];

/**
 * `answer` as the client gets it: the JSON of what `schema` declares, and no
 * more. Types let extra fields through (a row's `password` fits `{ id: number }`),
 * so this is where they are dropped. An answer that does not match is our bug,
 * a 500.
 */
function toWire(schema: ZodType, answer: unknown): unknown {
  const wire = schema.safeParse(JSON.parse(JSON.stringify(answer) ?? "null"));
  if (wire.success) return wire.data;
  throw new Error(`The answer does not match its contract.\n${z.prettifyError(wire.error)}`);
}

/**
 * The router that answers `contract`, one handler per endpoint. Each gets the
 * parsed request and returns the data; the envelope and the status come from
 * the contract. Mount it at `contract.base`.
 */
export function contractRoutes<E extends Endpoints>(
  contract: Contract<E>,
  routes: { [K in keyof E]: Route<E[K]> },
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  for (const [name, endpoint] of Object.entries<Endpoint>(contract.endpoints)) {
    const [method, path] = endpoint.route.split(" ") as [string, string];
    const chain = [routes[name]].flat();
    const handler = chain.at(-1) as (request: object) => Promise<unknown>;
    for (const middleware of chain.slice(0, -1)) router.on(method, path, middleware as Middleware);

    router.on(method, path, async (c) => {
      const { returns } = endpoint;
      // Not for a `Response` of the handler's own: reading `c.res` changes its headers.
      const cookies = returns.kind === "json" ? c.res.headers.getSetCookie() : [];
      const answer = await handler({
        c,
        params: c.req.param(),
        query: endpoint.query && parseQuery(c, endpoint.query),
        body: endpoint.body && (await parseBody(c, endpoint.body)),
        form: endpoint.form && (await parseForm(c, endpoint.form)),
      });
      if (returns.kind !== "json") {
        return returns.kind === "empty" ? noContent(c) : (answer as Response);
      }
      try {
        return ok(c, toWire(returns.schema, answer), returns.status);
      } catch (error) {
        // Drop the cookies the handler set: a sign-in that fails here must not leave a session.
        c.header("Set-Cookie", undefined);
        for (const cookie of cookies) c.header("Set-Cookie", cookie, { append: true });
        throw error;
      }
    });
  }
  return router;
}
