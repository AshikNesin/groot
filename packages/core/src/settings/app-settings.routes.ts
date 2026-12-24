import { contractRoutes } from "../contract-routes";
import * as appSettingsService from "./app-settings.service";
import { appSettingsContract } from "./app-settings.schema";

export default contractRoutes(appSettingsContract, {
  list: () => appSettingsService.getAll(),
  create: ({ body }) => appSettingsService.create({ data: body }),
  get: ({ params }) => appSettingsService.get({ key: params.key }),
  upsert: ({ params, body }) => appSettingsService.upsert({ key: params.key, data: body }),
  remove: ({ params }) => appSettingsService.deleteSetting({ key: params.key }),
});
