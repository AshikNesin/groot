import type { CreateAppOptions } from "@groot/core/app";
import { createWebApp } from "../../apps/web/src/server/app";
import type { TestApp } from "./api/client";

export { api, signIn } from "./api/client";

/**
 * This project's own app, for the tests in `tests/server/app`. A test that
 * syncs to child projects uses `./api/kit-app` instead. Pass `clientAddress`
 * to say who each request is from.
 */
export function createTestApp(options: Omit<CreateAppOptions, "routes"> = {}): TestApp {
  return createWebApp(options);
}
