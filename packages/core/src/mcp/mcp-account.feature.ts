import { defineFeature } from "../feature";
import mcpAccountRoutes from "./mcp-account.routes";
import { mcpAccountContract } from "./mcp.schema";

export const mcpAccountFeature = defineFeature({
  name: "mcp-account",
  access: "session",
  base: mcpAccountContract.base,
  routes: mcpAccountRoutes,
});
