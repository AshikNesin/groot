import { Hono } from "hono";
import type { AppEnv } from "@groot/core/types";
import { ok, noContent } from "@groot/core/utils/api-response.utils";
import { parseBody, parseId } from "@groot/core/utils/controller.utils";
import * as todoService from "./todo.service";
import { createTodoSchema, updateTodoSchema } from "./todo.schema";

const router = new Hono<AppEnv>();

router.get("/", async (c) => ok(c, await todoService.findAll()));

router.post("/", async (c) => {
  const payload = await parseBody(c, createTodoSchema);
  return ok(c, await todoService.create({ data: payload }), 201);
});

router.get("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  return ok(c, await todoService.findById({ id }));
});

router.put("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const payload = await parseBody(c, updateTodoSchema);
  return ok(c, await todoService.update({ id, data: payload }));
});

router.delete("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  await todoService.deleteTodo({ id });
  return noContent(c);
});

export default router;
