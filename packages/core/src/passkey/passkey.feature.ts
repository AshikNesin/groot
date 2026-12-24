import { defineFeature } from "../feature";
import passkeyRoutes from "./passkey.routes";
import { passkeyContract } from "./passkey.schema";

/** Passkey sign-in and management. Every route outside `open` has a guard of its own. */
export const passkeyFeature = defineFeature({
  name: "passkey",
  access: "public",
  base: passkeyContract.base,
  open: ["POST /login/options", "POST /login/verify"],
  routes: passkeyRoutes,
});
