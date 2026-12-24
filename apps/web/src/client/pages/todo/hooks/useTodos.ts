import { contractClient } from "@groot/shell/lib/contract-client";
import { usePageQuery } from "@groot/shell/lib/query-view";
import { todosContract } from "../../../../server/api/todo/todo.schema";

/** The React Query key of the todo list; every todo mutation invalidates it. */
export const TODOS_KEY = ["todos"] as const;

/**
 * The todo API calls. They reject on failure; the page runs them through
 * `useAction` (`@groot/shell/lib/feedback`), which toasts and invalidates
 * `TODOS_KEY`.
 */
export const todosApi = contractClient(todosContract);

/** The todo list; show it with `QueryView`. */
export function useTodos() {
  return usePageQuery({
    queryKey: TODOS_KEY,
    queryFn: () => todosApi.list(),
  });
}
