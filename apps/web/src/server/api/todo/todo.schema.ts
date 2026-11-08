import { z } from "zod";

export const createTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  completed: z.boolean().optional().default(false),
});

export const updateTodoSchema = createTodoSchema.partial();

export type CreateTodoDTO = z.infer<typeof createTodoSchema>;
export type UpdateTodoDTO = z.infer<typeof updateTodoSchema>;

/** The body `POST /todos` accepts (`completed` defaults to false). */
export type CreateTodoInput = z.input<typeof createTodoSchema>;
/** The body `PUT /todos/:id` accepts. */
export type UpdateTodoInput = z.input<typeof updateTodoSchema>;

/**
 * A todo as `/api/v1/todos` returns it over JSON: the `todos` row with its
 * timestamps as ISO strings. Declared in this zod-only module so the client
 * imports it type-only without the server graph;
 * `tests/server/api/todos.test.ts` checks it against the table.
 */
export interface Todo {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}
