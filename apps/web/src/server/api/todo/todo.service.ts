import { desc, eq, sql } from "drizzle-orm";
import { db } from "@groot/core/database";
import { Boom } from "@groot/core/errors";
import { todos, type Todo } from "../../db/schema";
import type { CreateTodoDTO, UpdateTodoDTO } from "./todo.schema";

/**
 * A todo is open or done. `completed` and `completedAt` move together and only
 * here: marking it done stamps `completedAt` (an already-done todo keeps its
 * stamp), reopening it clears the stamp.
 */
function completion(completed: boolean | undefined) {
  if (completed === undefined) return {};
  if (!completed) return { completed, completedAt: null };
  return { completed, completedAt: sql`coalesce(${todos.completedAt}, ${Date.now()})` };
}

export async function create({ data }: { data: CreateTodoDTO }): Promise<Todo> {
  const [todo] = await db
    .insert(todos)
    .values({ ...data, completedAt: data.completed ? new Date() : null })
    .returning();
  return todo!;
}

export async function findAll(): Promise<Todo[]> {
  return db.select().from(todos).orderBy(desc(todos.createdAt), desc(todos.id));
}

export async function findById({ id }: { id: number }): Promise<Todo> {
  const [todo] = await db.select().from(todos).where(eq(todos.id, id)).limit(1);
  if (!todo) {
    throw Boom.notFound("Todo not found");
  }
  return todo;
}

/**
 * Update a todo. The write is also the existence check: `RETURNING` is empty
 * when no row matched (the todo is missing, or was deleted while this request
 * was in flight), which is the `404`.
 */
export async function update({ id, data }: { id: number; data: UpdateTodoDTO }): Promise<Todo> {
  const [todo] = await db
    .update(todos)
    .set({ ...data, ...completion(data.completed) })
    .where(eq(todos.id, id))
    .returning();
  if (!todo) throw Boom.notFound("Todo not found");
  return todo;
}

/** Delete a todo. As with `update`, an empty `RETURNING` is the `404`. */
export async function deleteTodo({ id }: { id: number }): Promise<Todo> {
  const [todo] = await db.delete(todos).where(eq(todos.id, id)).returning();
  if (!todo) throw Boom.notFound("Todo not found");
  return todo;
}
