import { contractRoutes } from "@groot/core/contract-routes";
import { defineFeature } from "@groot/core/feature";
import { parseId } from "@groot/core/utils/controller.utils";
import { todoCleanup, todoSummary } from "./todo.jobs";
import { todoTools } from "./todo.mcp";
import * as todoService from "./todo.service";
import { todosContract } from "./todo.schema";

export const todosFeature = defineFeature({
  name: "todos",
  access: "session",
  base: todosContract.base,
  routes: contractRoutes(todosContract, {
    list: () => todoService.findAll(),
    create: ({ body }) => todoService.create({ data: body }),
    get: ({ params }) => todoService.findById({ id: parseId(params.id) }),
    update: ({ params, body }) => todoService.update({ id: parseId(params.id), data: body }),
    remove: async ({ params }) => {
      await todoService.deleteTodo({ id: parseId(params.id) });
    },
  }),
  jobs: [todoCleanup, todoSummary],
  tools: todoTools,
});
