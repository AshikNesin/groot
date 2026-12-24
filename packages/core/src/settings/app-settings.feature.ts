import { defineFeature } from "../feature";
import appSettingsRoutes from "./app-settings.routes";
import { appSettingsContract } from "./app-settings.schema";

export const appSettingsFeature = defineFeature({
  name: "settings",
  access: "session",
  base: appSettingsContract.base,
  routes: appSettingsRoutes,
});
