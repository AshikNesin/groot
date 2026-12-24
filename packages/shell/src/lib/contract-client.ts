import type { z } from "zod";
import type {
  Bytes,
  Contract,
  Endpoint,
  Endpoints,
  Json,
  Params,
  Sent,
} from "@groot/core/contract";
import { apiClient, buildUrl } from "./api";

/** `T`, with each key that may be left out made optional. */
type Loose<T> = { [K in keyof T as object extends T[K] ? K : never]?: T[K] } & {
  [K in keyof T as object extends T[K] ? never : K]: T[K];
};
type Declared<E extends Endpoint> = Params<E, string | number> & Sent<E>;
/** What `E` declares, and none of the parts it does not. */
type Request<E extends Endpoint> = Loose<Declared<E>> & {
  [K in Exclude<keyof AnyRequest, keyof Declared<E>>]?: never;
};
/** No argument is needed when nothing in the request is required. */
type Arguments<E extends Endpoint> =
  object extends Request<E> ? [request?: Request<E>] : [request: Request<E>];

type Call<E extends Endpoint> =
  E["returns"] extends Json<infer S>
    ? (...args: Arguments<E>) => Promise<z.output<S>>
    : E["returns"] extends Bytes
      ? { (...args: Arguments<E>): Promise<Blob>; url(...args: Arguments<E>): string }
      : (...args: Arguments<E>) => Promise<void>;

type ContractClient<E extends Endpoints> = { [K in keyof E]: Call<E[K]> };

/** What a call passes, for the code below that serves every endpoint. */
interface AnyRequest {
  params?: Record<string, string | number>;
  query?: Record<string, unknown>;
  body?: unknown;
  form?: Record<string, unknown>;
}

function pathOf(base: string, route: string, params: AnyRequest["params"] = {}): string {
  const path = route.slice(route.indexOf(" ") + 1);
  if (path === "/") return base;
  const segments = path.split("/").map((segment) => {
    // A param is a whole segment, and may carry its pattern: `:year{[0-9]{4}}`.
    const name = /^:([^{]+)/.exec(segment)?.[1];
    if (name === undefined) return segment;
    const value = String(params[name]);
    // `encodeURIComponent` keeps dots, and `fetch` resolves these away: `/files/..` is `/`.
    if (/^\.{0,2}$/.test(value)) throw new Error(`"${value}" cannot be the ${name} of a URL`);
    return encodeURIComponent(value);
  });
  return base + segments.join("/");
}

function formData(form: Record<string, unknown>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(form)) {
    for (const item of [value].flat()) {
      if (item !== undefined) data.append(name, item instanceof Blob ? item : String(item));
    }
  }
  return data;
}

function caller(base: string, { route, returns }: Endpoint) {
  if (returns.kind === "bytes") {
    return Object.assign(
      async ({ params, query }: AnyRequest = {}) =>
        apiClient.getBlob(pathOf(base, route, params), query),
      {
        url: ({ params, query }: AnyRequest = {}) => buildUrl(pathOf(base, route, params), query),
      },
    );
  }
  const method = route.slice(0, route.indexOf(" "));
  return async ({ params, query, body, form }: AnyRequest = {}) =>
    apiClient.request(method, pathOf(base, route, params), {
      params: query,
      body: form ? formData(form) : body,
      emptyOk: returns.kind === "empty",
    });
}

/**
 * The browser's side of a contract, one function per endpoint:
 * `contractClient(todosContract).update({ params: { id }, body })`. Each
 * resolves with the response's `data` and rejects as `apiClient` does.
 */
export function contractClient<E extends Endpoints>(contract: Contract<E>): ContractClient<E> {
  return Object.fromEntries(
    Object.entries<Endpoint>(contract.endpoints).map(([name, endpoint]) => [
      name,
      caller(contract.base, endpoint),
    ]),
  ) as unknown as ContractClient<E>;
}
