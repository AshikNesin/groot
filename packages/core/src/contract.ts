import type { ZodType, z } from "zod";

/**
 * An API slice's contract: its base path and, by name, each endpoint's route,
 * request schemas and response schema. The server answers it with
 * `contractRoutes` (`./contract-routes`) and the browser calls it with
 * `contractClient` (`@groot/shell/lib/contract-client`).
 *
 * Contracts live in the slice's web-neutral `*.schema.ts`, and the client
 * bundles them: import only `zod`, this module and other `*.schema` modules.
 */

/** `{ success: true, data }`, with `data` as `schema` describes its JSON. */
export interface Json<S extends ZodType = ZodType> {
  kind: "json";
  schema: S;
  status: 200 | 201;
}

/** A `204`, with no body. */
export interface Empty {
  kind: "empty";
}

/**
 * Bytes: a file, or a stream such as a ZIP built as it is sent. The handler
 * builds the `Response` (its headers and body are outside the contract), and
 * the client reads it as a `Blob` or takes its URL.
 */
export interface Bytes {
  kind: "bytes";
}

/**
 * JSON in the shape of `schema`: `json(todoSchema)`, `json(todoSchema, 201)`.
 * The server parses each answer with it, and `z.object()` drops the fields it
 * does not name, so a handler may return a whole row. `z.looseObject()` and
 * `z.custom<T>()` drop nothing: use them only for JSON that a library defines.
 * Dates are strings: `z.string()`. Do not use `z.coerce.*` in an answer: it
 * turns a handler's `null` into "null" or 0.
 */
export function json<S extends ZodType>(schema: S, status: Json["status"] = 200): Json<S> {
  return { kind: "json", schema, status };
}
export const empty: Empty = { kind: "empty" };
export const bytes: Bytes = { kind: "bytes" };

type Fields = ZodType<unknown, Record<string, unknown>>;

/** Reading answers JSON or bytes, and a browser sends no body with it. */
interface Read {
  route: `GET /${string}`;
  query?: Fields;
  body?: never;
  form?: never;
  returns: Json | Bytes;
}

interface Write {
  route: `${"POST" | "PUT" | "PATCH" | "DELETE"} /${string}`;
  query?: Fields;
  returns: Json | Empty;
}

export type Endpoint =
  | Read
  /** `body` is JSON; `form` is `multipart/form-data`, where an array is a repeated field. */
  | (Write & { body?: ZodType; form?: never })
  | (Write & { body?: never; form: Fields });
export type Endpoints = Record<string, Endpoint>;

export interface Contract<E extends Endpoints = Endpoints> {
  /** Where the router is mounted under `/api/v1`, e.g. `/todos`. */
  base: `/${string}`;
  endpoints: E;
}

/** Hono matches in this order, so `/files/download` goes before `/files/:id`. */
export function defineContract<const B extends `/${string}`, const E extends Endpoints>(
  base: B & CheckedBase<B>,
  endpoints: E & { [K in keyof E]: Checked<E[K]> },
): Contract<E> {
  return { base, endpoints };
}

/** A param is a whole segment, with an optional `{pattern}`. */
type ParamName<Segment> = Segment extends `:${infer Name}{${string}`
  ? Name
  : Segment extends `:${infer Name}`
    ? Name
    : never;
type Segments<Path> = Path extends `${infer Segment}/${infer Rest}`
  ? Segment | Segments<Rest>
  : Path;
type ParamsOf<Route> = Route extends `${string} ${infer Path}` ? ParamName<Segments<Path>> : never;

/** An endpoint's `:params`, each a `Value`; no key when its route has none. */
export type Params<E extends Endpoint, Value> = [ParamsOf<E["route"]>] extends [never]
  ? unknown
  : { params: Record<ParamsOf<E["route"]>, Value> };

type RequestPart = "query" | "body" | "form";
/** The request as the client passes it, before the schemas parse it. */
export type Sent<E> = { [K in keyof E & RequestPart]: z.input<E[K]> };
/** The request as the handler gets it, parsed. */
export type Parsed<E> = { [K in keyof E & RequestPart]: z.output<E[K]> };

/** What a handler may return where JSON has `T`: `T`, with a `Date` allowed for a string. */
export type Sendable<T> = T extends string
  ? string extends T
    ? T | Date
    : T
  : T extends object
    ? { [K in keyof T]: Sendable<T[K]> }
    : T;

/*
 * What `defineContract` refuses. Each check gives `unknown` when it passes, or
 * a type nothing has, whose message the compiler prints at the part to fix.
 */
interface Refused<Message> {
  error: Message;
}
type Must<T, Safe, Message> = [T] extends [Safe] ? unknown : Refused<Message>;

/** `T`, with `never` in place of each part that JSON does not carry as it is, and of `any`. */
type JsonSafe<T, Unknown = never> = unknown extends T
  ? 0 extends 1 & T
    ? never
    : Unknown
  : [z.JSONType] extends [T] // `z.json()`, whose type is recursive
    ? T
    : T extends string | number | boolean | null | undefined
      ? T
      : T extends bigint | symbol | ((...args: never) => unknown)
        ? never
        : { [K in keyof T]: JsonSafe<T[K], Unknown> };

/** An answer may hold `unknown`, which the client has to narrow. `apiClient` refuses a null one. */
type AnswerSafe<T> = JsonSafe<T, unknown> & NonNullable<unknown>;

/**
 * A value sent as text. The server gets a number as text, so the schema has to
 * take both. A boolean is `z.stringbool()`: these types cannot tell it from
 * `z.coerce.boolean<string>()`, which reads "false" as true.
 */
type TextSafe<T> = unknown extends T
  ? never
  : [Extract<T, number>] extends [never]
    ? string | undefined
    : string extends T
      ? string | number | undefined
      : never;
type QuerySafe<T> = unknown extends T ? never : { [K in keyof T]: TextSafe<T[K]> };

type List<T> = Extract<T, readonly unknown[]>;
/** One file or value of a repeated field arrives alone, so a list's schema has to take it alone. */
type FormValueSafe<T> = unknown extends T
  ? never
  : [List<T>[number]] extends [Exclude<T, List<T>>]
    ? List<T> | Blob | TextSafe<Exclude<T, List<T> | Blob>>
    : never;
type FormSafe<T> = unknown extends T ? never : { [K in keyof T]: FormValueSafe<T[K]> };

/** Whether `T` is a type such as `string`, which an annotation leaves, and not literal text. */
type IsWide<T extends string> = NonNullable<unknown> extends Record<T, 1> ? true : false;

type CheckedBase<B extends string> =
  IsWide<B> extends true
    ? Refused<"Write the base in the call: a type annotation hides it from these checks.">
    : B extends `${string}${":" | "*"}${string}` | `${string}/`
      ? Refused<"The base is fixed text such as /todos. Put a :param in each endpoint's route.">
      : unknown;

type CheckedRoute<Route extends string> =
  IsWide<Route> extends true
    ? Refused<"Write the endpoints in the call: a type annotation hides them from these checks.">
    : [CheckedSegment<Segments<Route>>] extends [never]
      ? unknown
      : Refused<CheckedSegment<Segments<Route>>>;

/** What is wrong with a segment, or `never`. */
type CheckedSegment<Segment> = Segment extends `*${string}`
  ? "A client cannot call a wildcard. Name the part: /files/:path{.+}"
  : Segment extends `:${string}?`
    ? "Declare a route with the param and one without it, not an optional param."
    : Segment extends `:${string}{${string}}`
      ? never
      : Segment extends `${string}${"{" | "}"}${string}`
        ? "A pattern ends its segment and has no slash, which the client sends as %2F: /:path{.+}"
        : never;

type Checked<E> = (E extends { route: infer Route extends string }
  ? { route: CheckedRoute<Route> }
  : unknown) &
  (E extends { query: infer S extends ZodType }
    ? {
        query: Must<
          z.input<S>,
          QuerySafe<z.input<S>>,
          "A query is text: z.coerce.number<number | string>() for a number, z.stringbool() for a boolean, .optional() rather than .nullable()"
        >;
      }
    : unknown) &
  (E extends { form: infer S extends ZodType }
    ? {
        form: Must<
          z.input<S>,
          FormSafe<z.input<S>>,
          "A form is files and text: z.coerce.number<number | string>() for a number, z.stringbool() for a boolean, z.preprocess((v: File | File[]) => [v].flat(), z.array(z.instanceof(File))) for files"
        >;
      }
    : unknown) &
  (E extends { body: infer S extends ZodType }
    ? {
        body: Must<
          z.input<S>,
          JsonSafe<z.input<S>>,
          "The caller sends JSON: z.iso.datetime() for a date, z.json() for any value, z.coerce.number<number>() rather than z.coerce.number()"
        >;
      }
    : unknown) &
  (E extends { returns: Json<infer S> }
    ? {
        // Each on its own: in a union, an input of `unknown` would hide an output of `Date`.
        returns: Must<
          [z.output<S>, z.input<S>],
          [AnswerSafe<z.output<S>>, AnswerSafe<z.input<S>>],
          "The response is JSON: z.string() for a date, z.unknown() for any value, and never null as a whole"
        >;
      }
    : unknown);
