import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import type { Todo } from "../../db/schema";
import * as todoService from "./todo.service";

/**
 * The todo tools: the reference for exposing a feature over MCP. Each tool
 * validates its input with Zod, calls the same service the HTTP routes call,
 * and returns the result as text and as `structuredContent`. A thrown error
 * (an unknown id is a 404 `Boom`) becomes a tool error the model can read.
 */

const todoShape = z.object({
  id: z.number(),
  title: z.string(),
  completed: z.boolean(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

function wire(todo: Todo) {
  return {
    id: todo.id,
    title: todo.title,
    completed: todo.completed,
    completedAt: todo.completedAt?.toISOString() ?? null,
    createdAt: todo.createdAt.toISOString(),
    updatedAt: todo.updatedAt.toISOString(),
  };
}

function result<T extends Record<string, unknown>>(structuredContent: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }],
    structuredContent,
  };
}

export function registerTodoTools(server: McpServer): void {
  server.registerTool(
    "list_todos",
    {
      title: "List todos",
      description: "List every todo, newest first.",
      inputSchema: z.object({}),
      outputSchema: z.object({ todos: z.array(todoShape) }),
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
      outputSchema: todoShape,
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
      outputSchema: todoShape,
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async ({ id, completed }) =>
      result(wire(await todoService.update({ id, data: { completed } }))),
  );
}
