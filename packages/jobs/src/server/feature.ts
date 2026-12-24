import { defineFeature } from "@groot/core/feature";
import { jobHandlers } from "./routes";
import { jobsContract } from "./wire-types";

/**
 * The jobs dashboard's API. It queues any registered job, rewrites schedules
 * and purges the queue, so it is for admins only.
 */
export const jobsFeature = defineFeature({
  name: "jobs",
  access: "admin",
  base: jobsContract.base,
  routes: jobHandlers,
});
