import { setCookie } from "hono/cookie";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { createApp } from "@groot/core/app";
import { bytes, defineContract, empty, type Endpoints, json } from "@groot/core/contract";
import { contractRoutes } from "@groot/core/contract-routes";
import { routeBodyLimit } from "@groot/core/middlewares/body-limit.middleware";
import { contractClient } from "../../../packages/shell/src/lib/contract-client";
import { FIXED_NOW } from "../../test-clock";

const entrySchema = z.object({
  name: z.string(),
  size: z.number(),
  addedAt: z.string().nullable(),
});

/** The hard endpoints, shaped like the storage API's: an upload, a rename, a streamed ZIP. */
const filesContract = defineContract("/files", {
  list: {
    route: "GET /",
    query: z.object({
      folder: z.string().default(""),
      limit: z.coerce.number<number | string>().int().optional(),
      hidden: z.stringbool().default(false),
    }),
    returns: json(z.array(entrySchema)),
  },
  upload: {
    route: "POST /upload",
    form: z.object({
      file: z.preprocess(
        (value: File | File[]) => [value].flat(),
        z.array(z.instanceof(File)).max(2, "Too many files"),
      ),
      folder: z.string().default(""),
    }),
    returns: json(z.object({ uploaded: z.array(z.string()) }), 201),
  },
  rename: {
    route: "PUT /rename",
    body: z.object({ from: z.string().min(1, "Required"), to: z.string() }),
    returns: json(entrySchema),
  },
  zip: {
    route: "GET /folders:zip",
    query: z.object({ folder: z.string().default("") }),
    returns: bytes,
  },
  byYear: { route: "GET /year/:year{[0-9]{4}}/:month", returns: json(entrySchema) },
  removeFolder: { route: "DELETE /folders/:path{.+}", returns: empty },
});

const MAX_UPLOAD_BYTES = 2048;
const removed: string[] = [];
const entry = (name: string) => ({ name, size: 1, addedAt: new Date() });

const fileRoutes = contractRoutes(filesContract, {
  list: async ({ query }) =>
    [entry(`${query.folder}a`), entry("b"), ...(query.hidden ? [entry(".c")] : [])].slice(
      0,
      query.limit,
    ),
  upload: [
    routeBodyLimit(MAX_UPLOAD_BYTES),
    async ({ form }) => ({ uploaded: form.file.map((file) => form.folder + file.name) }),
  ],
  rename: async ({ body }) => entry(body.to),
  zip: async ({ c, query }) =>
    c.body(new Blob(["PK", query.folder]).stream(), 200, { "Content-Type": "application/zip" }),
  byYear: async ({ params }) => entry(`${params.year}-${params.month}`),
  removeFolder: async ({ params }) => {
    removed.push(params.path);
  },
});

const app = createApp({ routes: (hono) => hono.route(`/api/v1${filesContract.base}`, fileRoutes) });
const files = contractClient(filesContract);

/** Send the browser client's requests to the real router; returns the URLs it asked for. */
function connect(server = app): string[] {
  const urls: string[] = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    urls.push(`${init.method} ${url}`);
    return server.request(url, init);
  });
  return urls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("contractRoutes and contractClient", () => {
  it("round-trips a query and answers dates as ISO strings", async () => {
    const urls = connect();
    expect(await files.list({ query: { folder: "docs/", limit: 1 } })).toEqual([
      { name: "docs/a", size: 1, addedAt: FIXED_NOW },
    ]);
    expect(await files.list()).toHaveLength(2);
    expect(urls.slice(0, 2)).toEqual([
      "GET /api/v1/files?folder=docs%2F&limit=1",
      "GET /api/v1/files",
    ]);
  });

  it("reads a boolean query with z.stringbool(), so false is false", async () => {
    connect();
    expect(await files.list({ query: { hidden: "false" } })).toHaveLength(2);
    expect(await files.list({ query: { hidden: "true" } })).toHaveLength(3);
  });

  it("refuses a query, a body or a form its schema refuses, in the error envelope", async () => {
    connect();
    const refusal = (details: object) => ({ status: 400, code: "VALIDATION_ERROR", details });

    await expect(files.list({ query: { limit: "ten" } })).rejects.toMatchObject(
      refusal({ limit: [expect.any(String)] }),
    );
    await expect(files.rename({ body: { from: "", to: "b" } })).rejects.toMatchObject(
      refusal({ from: ["Required"] }),
    );
    const three = ["1", "2", "3"].map((name) => new File([], name));
    await expect(files.upload({ form: { file: three } })).rejects.toMatchObject(
      refusal({ file: ["Too many files"] }),
    );
  });

  it("uploads a multipart form behind the endpoint's own middleware", async () => {
    connect();
    const one = new File(["1"], "1.txt");
    const two = new File(["2"], "2.txt");
    expect(await files.upload({ form: { file: [one, two], folder: "docs/" } })).toEqual({
      uploaded: ["docs/1.txt", "docs/2.txt"],
    });
    expect(await files.upload({ form: { file: one } })).toEqual({ uploaded: ["1.txt"] });

    const big = new File(["x".repeat(MAX_UPLOAD_BYTES)], "big.txt");
    await expect(files.upload({ form: { file: big } })).rejects.toMatchObject({ status: 413 });
  });

  it("downloads a streamed response as a Blob, or gives its URL", async () => {
    connect();
    const zip = await files.zip({ query: { folder: "docs" } });
    expect(zip.type).toBe("application/zip");
    expect(await zip.text()).toBe("PKdocs");
    expect(files.zip.url({ query: { folder: "docs" } })).toBe(
      "/api/v1/files/folders:zip?folder=docs",
    );
  });

  it("fills params that have a pattern or span segments, and resolves with nothing on a 204", async () => {
    const urls = connect();
    expect(await files.byYear({ params: { year: 2026, month: "q1/q2" } })).toMatchObject({
      name: "2026-q1/q2",
    });
    expect(await files.removeFolder({ params: { path: "docs/2026 q1" } })).toBeUndefined();
    expect(removed).toEqual(["docs/2026 q1"]);
    expect(urls).toEqual([
      "GET /api/v1/files/year/2026/q1%2Fq2",
      "DELETE /api/v1/files/folders/docs%2F2026%20q1",
    ]);
  });

  it("sends no request for a param that would name another path", async () => {
    const urls = connect();
    for (const path of ["..", ".", ""]) {
      await expect(files.removeFolder({ params: { path } })).rejects.toThrow("path");
    }
    expect(urls).toEqual([]);
  });
});

describe("what the server sends", () => {
  const accountSchema = z.object({ id: z.number(), email: z.string() });
  type Account = z.infer<typeof accountSchema>;
  const accounts = defineContract("/accounts", {
    list: { route: "GET /", returns: json(z.array(accountSchema)) },
  });
  const serving = (list: () => Promise<Account[]>) =>
    createApp({
      routes: (hono) => hono.route("/api/v1/accounts", contractRoutes(accounts, { list })),
    });

  it("never includes a field the contract does not declare", async () => {
    // `Promise<Account[]>` accepts whole rows, as a service's own return type does.
    const rows = [{ id: 1, email: "a@example.com", password: "hash", tokenVersion: 3 }];
    const response = await serving(async () => rows).request("/api/v1/accounts");
    expect(await response.json()).toEqual({
      success: true,
      data: [{ id: 1, email: "a@example.com" }],
    });
  });

  it("is a 500, not a broken answer, when it does not match the contract", async () => {
    const response = await serving(async () => [{ id: 1 }] as Account[]).request(
      "/api/v1/accounts",
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ success: false });
  });

  it("signs nobody in when a sign-in does not match the contract", async () => {
    const signIns = defineContract("/sign-in", {
      signIn: { route: "POST /", returns: json(accountSchema) },
    });
    const routes = contractRoutes(signIns, {
      signIn: [
        async (c, next) => {
          setCookie(c, "visit", "1");
          await next();
        },
        async ({ c }) => {
          setCookie(c, "token", "session");
          return { id: 1 } as Account;
        },
      ],
    });
    const app = createApp({ routes: (hono) => hono.route("/api/v1/sign-in", routes) });
    const response = await app.request("/api/v1/sign-in", { method: "POST" });
    expect(response.status).toBe(500);
    // The middleware's own cookie stays: it may have replaced one that no longer works.
    expect(response.headers.getSetCookie()).toEqual(["visit=1; Path=/"]);
  });
});

/*
 * Mistakes that must not compile. `pnpm typecheck` checks them: it fails when
 * a `@ts-expect-error` has no error under it. Nothing here runs.
 */
const returns = json(entrySchema);

export function departuresFromAContract() {
  const contract = defineContract("/entries", {
    list: { route: "GET /", returns: json(z.array(entrySchema)) },
    save: { route: "PUT /:id", body: z.object({ name: z.string() }), returns },
    remove: { route: "DELETE /:id", returns: empty },
  });
  const list = async () => [entry("a")];
  const save = async () => entry("a");
  const remove = async () => {};
  const { addedAt: added, ...rest } = entry("a");

  // @ts-expect-error the server renames a response field
  contractRoutes(contract, { list, save: async () => ({ ...rest, added }), remove });
  // @ts-expect-error the server wraps the response
  contractRoutes(contract, { list: async () => ({ entries: await list() }), save, remove });
  // @ts-expect-error the server drops an endpoint
  contractRoutes(contract, { list, save });
  // @ts-expect-error a delete that nothing awaits
  contractRoutes(contract, { list, save, remove: () => void remove() });
  // @ts-expect-error a 204 cannot carry another answer: throw a Boom
  contractRoutes(contract, { list, save, remove: async ({ c }) => c.json({}, 404) });

  const client = contractClient(contract);
  // @ts-expect-error the client calls an endpoint the contract does not have
  void client.rename({ params: { id: 1 } });
  // @ts-expect-error the client leaves out a path param
  void client.remove();
  // @ts-expect-error the client sends the wrong body
  void client.save({ params: { id: 1 }, body: { title: "a" } });
  // @ts-expect-error the endpoint takes no query, so the filter would do nothing
  void client.list({ query: { completed: true } });
  // @ts-expect-error a GET takes no body
  void client.list({ body: { a: 1 } });
}

export function pathsAContractRefuses() {
  // @ts-expect-error the client cannot fill a param of the base
  defineContract("/projects/:projectId/tasks", { list: { route: "GET /", returns } });
  // @ts-expect-error an optional param is two routes
  defineContract("/entries", { get: { route: "GET /:id?", returns } });
  // @ts-expect-error the same, after a pattern
  defineContract("/entries", { get: { route: "GET /:id{[0-9]+}?", returns } });
  // @ts-expect-error a client cannot call a wildcard
  defineContract("/entries", { get: { route: "GET /files/*", returns } });
  // @ts-expect-error a wildcard base also answers /entries/other/files
  defineContract("/entries/*", { get: { route: "GET /files", returns } });
  // @ts-expect-error the client sends a slash as %2F, which this pattern refuses
  defineContract("/entries", { get: { route: "GET /:path{[a-z]{1,2}/[a-z]+}", returns } });

  // A type annotation hides the routes and schemas from every check above.
  const endpoints: Endpoints = { get: { route: "GET /:id?", returns } };
  // @ts-expect-error let defineContract infer the endpoints
  defineContract("/entries", endpoints);
  const base: `/${string}` = "/:projectId";
  // @ts-expect-error let defineContract infer the base
  defineContract(base, { get: { route: "GET /", returns } });
}

export function responsesAContractRefuses() {
  // @ts-expect-error a response needs its schema
  json();
  const get = { route: "GET /" } as const;
  // @ts-expect-error JSON has no Date
  defineContract("/x", { get: { ...get, returns: json(z.object({ at: z.date() })) } });
  // @ts-expect-error the client gets a string, not the Date this schema makes of `unknown`
  defineContract("/x", { get: { ...get, returns: json(z.object({ at: z.coerce.date() })) } });
  const maybeDate = z.object({ at: z.coerce.date().nullable() });
  // @ts-expect-error the same, nullable
  defineContract("/x", { get: { ...get, returns: json(maybeDate) } });
  // @ts-expect-error the same, in a list
  defineContract("/x", { get: { ...get, returns: json(z.array(z.coerce.date())) } });
  const preprocessed = z.object({ at: z.preprocess((value) => value, z.date()) });
  // @ts-expect-error the same, after a preprocess
  defineContract("/x", { get: { ...get, returns: json(preprocessed) } });
  // @ts-expect-error JSON has no bigint
  defineContract("/x", { get: { ...get, returns: json(z.object({ n: z.coerce.bigint() })) } });
  const toAny = z.unknown().transform((value): any => value);
  // @ts-expect-error `any` turns the client's checks off
  defineContract("/x", { get: { ...get, returns: json(z.object({ value: toAny })) } });
  // @ts-expect-error `any` turns the client's checks off: z.unknown()
  defineContract("/x", { get: { ...get, returns: json(z.object({ value: z.any() })) } });
  // @ts-expect-error apiClient rejects an envelope with no data
  defineContract("/x", { get: { ...get, returns: json(entrySchema.nullable()) } });
}

/** `unknown` is honest in a response: the client has to narrow it. */
export const untypedFields = defineContract("/x", {
  get: { route: "GET /", returns: json(z.object({ data: z.unknown(), n: z.coerce.number() })) },
});

/** Each compiles as a schema, and then refuses or misreads every request a client can send. */
export function requestsAContractRefuses() {
  const get = { route: "GET /", returns } as const;
  // @ts-expect-error a query carries "1", which z.number() refuses
  defineContract("/x", { get: { ...get, query: z.object({ n: z.number() }) } });
  // @ts-expect-error a query carries "true", which z.boolean() refuses
  defineContract("/x", { get: { ...get, query: z.object({ on: z.boolean() }) } });
  // @ts-expect-error z.coerce.boolean() reads "false" as true
  defineContract("/x", { get: { ...get, query: z.object({ on: z.coerce.boolean<boolean>() }) } });
  // @ts-expect-error a query has no null
  defineContract("/x", { get: { ...get, query: z.object({ q: z.string().nullable() }) } });
  // @ts-expect-error z.coerce.number() takes `unknown`, so nothing checks the caller
  defineContract("/x", { get: { ...get, query: z.object({ n: z.coerce.number() }) } });
  // @ts-expect-error `any` turns the caller's checks off
  defineContract("/x", { get: { ...get, query: z.any() } });

  const post = { route: "POST /", returns } as const;
  // @ts-expect-error a form carries "true", which z.boolean() refuses
  defineContract("/x", { add: { ...post, form: z.object({ on: z.boolean() }) } });
  // @ts-expect-error a single file arrives alone, not in an array
  defineContract("/x", { add: { ...post, form: z.object({ files: z.array(z.file()) }) } });
  // @ts-expect-error a JSON body carries a date as text, which z.date() refuses
  defineContract("/x", { add: { ...post, body: z.object({ at: z.date() }) } });
  // @ts-expect-error z.coerce.number() takes `unknown`, so nothing checks the caller
  defineContract("/x", { add: { ...post, body: z.object({ n: z.coerce.number() }) } });
}
