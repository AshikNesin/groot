import { type ReactElement, type ReactNode, useState } from "react";
import {
  hashKey,
  useQuery,
  type keepPreviousData,
  type QueryFunction,
  type QueryKey,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { ErrorState, RetryButton } from "@groot/ui/empty-state";
import { ApiError } from "./api";
import { describeError } from "./feedback";

/**
 * Loading data into a page: `usePageQuery` fetches it, `QueryView` shows it.
 * The query's data cannot be read anywhere else, so no page can render a
 * failed or loading request as an empty list.
 */

const RESULT = Symbol("query result");

/**
 * A query whose data only `<QueryView query={…}>` can read. It has no `data`,
 * so `query.data ?? []`, which shows a failed request as an empty list, does
 * not compile.
 */
export interface PageQuery<T> {
  readonly [RESULT]: { data: T | undefined; error: Error | null };
  /** Load it again; settles when the request does, and never rejects. */
  readonly refetch: () => Promise<void>;
  /** When the data on screen was loaded (epoch ms), 0 before the first load. */
  readonly dataUpdatedAt: number;
}

type AllowedOption =
  | "queryKey"
  | "queryFn"
  | "select"
  | "staleTime"
  | "gcTime"
  | "retry"
  | "retryDelay"
  | "refetchInterval"
  | "refetchIntervalInBackground"
  | "refetchOnMount"
  | "refetchOnReconnect"
  | "refetchOnWindowFocus"
  | "structuralSharing"
  | "meta";

/**
 * The options that cannot make a failed or loading query look like something
 * else. The rest are refused. Among them, `initialData: []` shows as a loaded
 * empty list; `enabled: false` and `subscribed: false` load forever, so call
 * the hook in a component that is rendered once the query can run.
 */
type PageQueryOptions<TFetched, T, TKey extends QueryKey> = Pick<
  UseQueryOptions<TFetched, Error, T, TKey>,
  Exclude<AllowedOption, "queryFn">
> & {
  queryFn: QueryFunction<TFetched, TKey>;
  /** `keepPreviousData` only: the rows of the last page or filter, while the next ones load. */
  placeholderData?: typeof keepPreviousData;
} & {
  [K in Exclude<keyof UseQueryOptions, AllowedOption | "placeholderData">]?: never;
};

/** React Query's `useQuery`, for data a page shows. Render the result with `QueryView`. */
export function usePageQuery<TFetched, T = TFetched, TKey extends QueryKey = QueryKey>(
  options: PageQueryOptions<TFetched, T, TKey>,
): PageQuery<T> {
  const result = useQuery<TFetched, Error, T, TKey>({
    ...options,
    // The default pauses a request while the browser is offline, which shows as
    // loading until it is back. Run it, so it fails and says so.
    networkMode: "always",
    // The type refuses these two, but not in an untyped object spread into `options`.
    enabled: true,
    subscribed: true,
  });

  // React Query forgets why a first load failed when it tries again. Remember
  // it until there is an answer, so the failure, and the focus on its Retry
  // button, stay on screen while the page refetches.
  const key = hashKey(options.queryKey);
  const [failed, setFailed] = useState<{ key: string; error: Error } | null>(null);
  const loaded = result.data !== undefined && !result.isPlaceholderData;
  if (loaded && failed) setFailed(null);
  if (!loaded && result.error && result.error !== failed?.error) {
    setFailed({ key, error: result.error });
  }
  const error = result.error ?? (!loaded && failed?.key === key ? failed.error : null);

  return {
    [RESULT]: { data: error && !loaded ? undefined : result.data, error },
    refetch: async () => {
      await result.refetch();
    },
    // A getter, so only a page that reads it renders again on every refetch.
    get dataUpdatedAt() {
      return result.dataUpdatedAt;
    },
  };
}

/**
 * The server answered that the thing is not there (404, 410) or not for this
 * person (403), so what it sent before no longer holds and a retry will not
 * help. A proxy's own 404, as while the app restarts, does not count: it has
 * no error envelope.
 */
export function isGone(error: unknown): boolean {
  return error instanceof ApiError && error.fromServer && [403, 404, 410].includes(error.status);
}

/** Why a query has nothing to show. */
export interface QueryFailure {
  /** "Couldn’t load <subject>". */
  title: string;
  /** The reason, for a person: the server's message, or the offline one (`describeError`). */
  message: string;
  /** Whether the server says it is gone, or not this person's to see (`isGone`). */
  gone: boolean;
  /** Settles when the request does; `RetryButton` and `ErrorState` are busy until then. */
  retry: () => Promise<void>;
}

/** One line: what failed, why, and a Retry button. */
function FailureLine({
  title,
  message,
  retry,
}: {
  title: string;
  message: string;
  retry: () => Promise<void>;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs text-destructive"
    >
      <p>
        {title}. {message}
      </p>
      <RetryButton size="xs" onRetry={retry} />
    </div>
  );
}

type DataOf<Q> = Q extends PageQuery<infer T> ? T : never;

/** Generic over the query, not its data, so a missing prop is the error TypeScript reports. */
type QueryViewProps<Q extends PageQuery<any>> = {
  query: Q;
  /** What is loaded, as it reads after "Couldn’t load": `todos`, `the job counts`. */
  subject: string;
  /** Shown until the first answer: a skeleton shaped like the content. */
  loading: ReactElement;
  /** Draws the failure, in place of the title, the reason and a Retry button. */
  error?: (failure: QueryFailure) => ReactElement;
  /** Show the failure as one line, for a menu or a small card. */
  compact?: boolean;
  /**
   * What a failed refetch does to data already on screen. By default the data
   * stays, under a line that says it could not be refreshed, unless the server
   * says it is gone (`isGone`). With `neverStale`, any failure replaces it: for
   * data a person grants something on, which may have expired.
   */
  neverStale?: boolean;
  /** The loaded content. It is a function, not a component: put hooks in a component it renders. */
  children: (data: DataOf<Q>) => ReactNode;
} & EmptyProps<DataOf<Q>>;

/** A list must say what an empty one looks like; other data has no general empty state. */
type EmptyProps<T> = [Extract<T, readonly unknown[]>] extends [never]
  ? { empty?: never }
  : {
      /** Shown when the list loaded and has no items; `null` for a panel that then hides. */
      empty: ReactElement | null;
    };

/**
 * Show a `usePageQuery` result: loading, failed, empty or loaded.
 *
 * ```tsx
 * <QueryView
 *   query={useTodos()}
 *   subject="todos"
 *   loading={<SkeletonList rows={5} />}
 *   empty={<EmptyState icon={ListChecks} title="No todos yet" />}
 * >
 *   {(todos) => <TodoList todos={todos} />}
 * </QueryView>
 * ```
 */
export function QueryView<Q extends PageQuery<any>>(props: QueryViewProps<Q>) {
  const { query, subject, loading, error: drawFailure, compact, neverStale, children } = props;
  const { data: loaded, error } = query[RESULT] as { data?: DataOf<Q>; error: Error | null };
  const gone = isGone(error);
  const data = error && (gone || neverStale) ? undefined : loaded;
  const retry = query.refetch;
  const message = describeError(error, "Please try again.");

  const view = () => {
    if (data !== undefined) {
      const isEmptyList = Array.isArray(data) && data.length === 0;
      return isEmptyList && props.empty !== undefined ? props.empty : children(data);
    }
    if (!error) return loading;
    const title = `Couldn’t load ${subject}`;
    if (drawFailure) return drawFailure({ title, message, gone, retry });
    if (compact) return <FailureLine title={title} message={message} retry={retry} />;
    return <ErrorState title={title} description={message} onRetry={retry} />;
  };

  // The content keeps its place in the tree from state to state, so parts that
  // look the same in two of them (a toolbar, an editor) keep their own state.
  return (
    <>
      {data !== undefined && error && (
        <FailureLine title={`Couldn’t refresh ${subject}`} message={message} retry={retry} />
      )}
      {view()}
    </>
  );
}
