import { z } from "zod";
import { defineTools } from "@groot/core/feature";
import type { Todo as TodoRow } from "../../db/schema";
import { todoSchema, type Todo } from "./todo.schema";
import * as todoService from "./todo.service";

/**
 * The todo tools: the reference for exposing a feature over MCP. Each tool
 * validates its input with Zod, calls the same service the HTTP routes call,
 * and returns the result as text and as `structuredContent`. A thrown error
 * (an unknown id is a 404 `Boom`) becomes a tool error the model can read.
 */

function wire(todo: TodoRow): Todo {
  return {
    id: todo.id,
    title: todo.title,
    completed: todo.completed,
    // As the API sends them: `toJSON()` is null for a date that cannot be read.
    completedAt: todo.completedAt?.toJSON() ?? null,
    createdAt: todo.createdAt.toJSON(),
    updatedAt: todo.updatedAt.toJSON(),
  };
}

function result<T extends Record<string, unknown>>(structuredContent: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }],
    structuredContent,
  };
}

export const todoTools = defineTools("todos", (server) => {
  server.registerTool(
    "list_todos",
    {
      title: "List todos",
      description: "List every todo, newest first.",
      inputSchema: z.object({}),
      outputSchema: z.object({ todos: z.array(todoSchema) }),
      annotations: { readOnlyHint: true },
    },
    async () => result({ todos: (await todoService.findAll()).map(wire) }),
  );

  server.registerTool(
    "create_todo",
    {
      title: "Create todo",
      description: "Add a todo.",
      inputSchema: z.object({ title: z.string().min(1).describe("What needs doing") }),
      outputSchema: todoSchema,
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ title }) =>
      result(wire(await todoService.create({ data: { title, completed: false } }))),
  );

  server.registerTool(
    "set_todo_completed",
    {
      title: "Complete or reopen a todo",
      description: "Mark a todo done, or reopen it.",
      inputSchema: z.object({ id: z.number().int().positive(), completed: z.boolean() }),
      outputSchema: todoSchema,
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async ({ id, completed }) =>
      result(wire(await todoService.update({ id, data: { completed } }))),
  );
});
