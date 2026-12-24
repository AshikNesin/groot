import { usePageQuery } from "@groot/shell/lib/query-view";
import { jobsApi } from "./api";

/** React Query keys for the dashboard; every key starts with "jobs". */
export const jobsKeys = {
  all: ["jobs"] as const,
  list: ["jobs", "list"] as const,
  stats: ["jobs", "stats"] as const,
  available: ["jobs", "available"] as const,
  scheduled: ["jobs", "scheduled"] as const,
  detail: (jobId: string) => ["jobs", "detail", jobId] as const,
};

// Operational view: always refetch on revisit/focus rather than serving the
// 5-minute-fresh data (overrides `SHELL_QUERY_DEFAULTS.queries.staleTime`
// from `@groot/shell/lib/query-client`).
export const JOBS_STALE_TIME = 0;

// Each hook below returns a query to show with `QueryView`.

export function useJobStats() {
  return usePageQuery({
    queryKey: jobsKeys.stats,
    queryFn: jobsApi.getJobStats,
    staleTime: JOBS_STALE_TIME,
  });
}

/** Job names seen in the queue plus every registered handler. */
export function useAvailableJobs() {
  return usePageQuery({
    queryKey: jobsKeys.available,
    queryFn: jobsApi.getAvailableJobs,
    staleTime: JOBS_STALE_TIME,
  });
}

export function useScheduledJobs() {
  return usePageQuery({
    queryKey: jobsKeys.scheduled,
    queryFn: jobsApi.getScheduledJobs,
    staleTime: JOBS_STALE_TIME,
  });
}
