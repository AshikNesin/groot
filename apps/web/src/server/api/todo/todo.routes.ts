import { contractRoutes } from "@groot/core/contract-routes";
import { parseId } from "@groot/core/utils/controller.utils";
import * as todoService from "./todo.service";
import { todosContract } from "./todo.schema";

export default contractRoutes(todosContract, {
  list: () => todoService.findAll(),
  create: ({ body }) => todoService.create({ data: body }),
  get: ({ params }) => todoService.findById({ id: parseId(params.id) }),
  update: ({ params, body }) => todoService.update({ id: parseId(params.id), data: body }),
  remove: async ({ params }) => {
    await todoService.deleteTodo({ id: parseId(params.id) });
  },
});
