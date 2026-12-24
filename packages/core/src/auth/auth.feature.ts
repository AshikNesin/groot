import { defineFeature } from "../feature";
import authRoutes from "./auth.routes";
import { authContract } from "./auth.schema";

/** Sign-in and accounts. Every route outside `open` has a guard of its own. */
export const authFeature = defineFeature({
  name: "auth",
  access: "public",
  base: authContract.base,
  open: ["POST /login", "GET /setup", "POST /setup"],
  routes: authRoutes,
});
