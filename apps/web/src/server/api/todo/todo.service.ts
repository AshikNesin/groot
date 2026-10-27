import { desc, eq } from "drizzle-orm";
import { db } from "@groot/core/database";
import { Boom } from "@groot/core/errors";
import { todos, type Todo } from "../../db/schema";
import type { CreateTodoDTO, UpdateTodoDTO } from "./todo.schema";

export async function create({ data }: { data: CreateTodoDTO }): Promise<Todo> {
  const [todo] = await db.insert(todos).values(data).returning();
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

export async function update({ id, data }: { id: number; data: UpdateTodoDTO }): Promise<Todo> {
  await findById({ id });
  const [todo] = await db.update(todos).set(data).where(eq(todos.id, id)).returning();
  return todo!;
}

export async function deleteTodo({ id }: { id: number }): Promise<Todo> {
  await findById({ id });
  const [todo] = await db.delete(todos).where(eq(todos.id, id)).returning();
  return todo!;
}
