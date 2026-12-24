import { jobsApi } from "./api";
import { JOBS_STALE_TIME, jobsKeys } from "./queries";
import { useJobsFilter } from "./useJobsFilter";
import { usePageQuery } from "@groot/shell/lib/query-view";
import { keepPreviousData } from "@tanstack/react-query";

/**
 * The jobs list: the URL-synced filter (`useJobsFilter()`) and the page of
 * jobs it selects, to show with `QueryView`. Search, the date preset and
 * pagination all run on the server, so `total` is the filter's full match
 * count. Row selection lives in `JobsTable`; stats, schedules and the dialogs
 * load and mutate on their own.
 */
export function useJobs() {
  const filter = useJobsFilter();

  const jobs = usePageQuery({
    // Keyed on the preset's name: the dates are resolved when the query runs.
    queryKey: [
      ...jobsKeys.list,
      filter.state,
      filter.queue,
      filter.search.trim(),
      filter.preset,
      filter.page,
    ],
    queryFn: () => jobsApi.getJobs(filter.listParams()),
    placeholderData: keepPreviousData,
    staleTime: JOBS_STALE_TIME,
  });

  return {
    filter,
    jobs,
    lastRefreshed: jobs.dataUpdatedAt ? new Date(jobs.dataUpdatedAt) : null,
  };
}
