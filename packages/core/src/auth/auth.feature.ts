import { defineFeature } from "../feature";
import authRoutes from "./auth.routes";
import { authContract } from "./auth.schema";

/** Sign-in and accounts. A signed-out person calls some of its routes, so each route has its own guard. */
export const authFeature = defineFeature({
  name: "auth",
  access: "public",
  base: authContract.base,
  routes: authRoutes,
});
