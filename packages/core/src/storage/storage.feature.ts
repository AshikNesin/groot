import { defineFeature } from "../feature";
import storageRoutes from "./storage.routes";
import { storageContract } from "./storage.schema";

export const storageFeature = defineFeature({
  name: "storage",
  access: "session",
  base: storageContract.base,
  routes: storageRoutes,
});
