import { config } from "@groot/core/config";

/** Defaults for every queued job; read lazily so app config overrides apply. */
export function defaultJobOptions() {
  return {
    retryLimit: config.jobs.retryLimit,
    retryDelaySeconds: config.jobs.retryDelaySeconds,
    priority: 0,
  };
}
