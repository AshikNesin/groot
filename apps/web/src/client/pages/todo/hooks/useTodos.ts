import { useQuery } from "@tanstack/react-query";
import { contractClient } from "@groot/shell/lib/contract-client";
import { todosContract } from "../../../../server/api/todo/todo.schema";

/** The React Query key of the todo list; every todo mutation invalidates it. */
export const TODOS_KEY = ["todos"] as const;

/**
 * The todo API calls. They reject on failure; the page runs them through
 * `useAction` (`@groot/shell/lib/feedback`), which toasts and invalidates
 * `TODOS_KEY`.
 */
export const todosApi = contractClient(todosContract);

export function useTodos() {
  return useQuery({
    queryKey: TODOS_KEY,
    queryFn: () => todosApi.list(),
  });
}
