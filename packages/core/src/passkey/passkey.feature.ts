import { defineFeature } from "../feature";
import passkeyRoutes from "./passkey.routes";
import { passkeyContract } from "./passkey.schema";

/** Passkey sign-in and management. A signed-out person calls some of its routes, so each route has its own guard. */
export const passkeyFeature = defineFeature({
  name: "passkey",
  access: "public",
  base: passkeyContract.base,
  routes: passkeyRoutes,
});
