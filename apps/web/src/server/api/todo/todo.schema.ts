import { z } from "zod";
import { defineContract, empty, json } from "@groot/core/contract";

export const createTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  completed: z.boolean().optional().default(false),
});

// Not `createTodoSchema.partial()`: that keeps `completed`'s default, so a
// title-only update would silently reopen a done todo. Omitted means unchanged.
const updateTodoSchema = z
  .object({
    title: z.string().min(1, "Title is required").optional(),
    completed: z.boolean().optional(),
  })
  .refine(({ title, completed }) => title !== undefined || completed !== undefined, {
    message: "Send a title, completed or both",
  });

export type CreateTodoDTO = z.infer<typeof createTodoSchema>;
export type UpdateTodoDTO = z.infer<typeof updateTodoSchema>;

/**
 * A todo as JSON carries it: the `todos` row with its timestamps as ISO
 * strings. The API and the MCP tools both answer with it;
 * `tests/server/app/todos.test.ts` checks it against the table.
 */
export const todoSchema = z.object({
  id: z.number(),
  title: z.string(),
  completed: z.boolean(),
  /** When it was marked done; null while open. */
  completedAt: z.string().nullable(),
  /** Null, like `updatedAt`, only when the row holds a date that cannot be read. */
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

export type Todo = z.infer<typeof todoSchema>;

/** `todo.feature.ts` answers it and `useTodos.ts` calls it. */
export const todosContract = defineContract("/todos", {
  list: { route: "GET /", returns: json(z.array(todoSchema)) },
  create: { route: "POST /", body: createTodoSchema, returns: json(todoSchema, 201) },
  get: { route: "GET /:id", returns: json(todoSchema) },
  update: { route: "PUT /:id", body: updateTodoSchema, returns: json(todoSchema) },
  remove: { route: "DELETE /:id", returns: empty },
});
