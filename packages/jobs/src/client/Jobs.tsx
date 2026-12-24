import type { ReactNode } from "react";
import { Button } from "@groot/ui/button";
import { Card } from "@groot/ui/card";
import { ErrorState } from "@groot/ui/empty-state";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { Section } from "@groot/shell/components/layout/Section";
import { QueryView } from "@groot/shell/lib/query-view";
import { formatRelativeTime } from "@groot/shell/lib/utils";
import { AddJobDialog } from "./components/AddJobDialog";
import { ScheduleJobDialog } from "./components/ScheduleJobDialog";
import { JobsFilters } from "./components/JobsFilters";
import { JobsStats } from "./components/JobsStats";
import { JobsTable } from "./components/JobsTable";
import { ScheduledJobsPanel } from "./components/ScheduledJobsPanel";
import { JobsTableSkeleton } from "./components/skeletons";
import { jobsTitle } from "./constants";
import { jobsKeys } from "./queries";
import { useJobs } from "./useJobs";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

export function Jobs() {
  const j = useJobs();
  const queryClient = useQueryClient();
  const refreshing = useIsFetching({ queryKey: jobsKeys.all }) > 0;
  const refresh = () => {
    void queryClient.refetchQueries({ queryKey: jobsKeys.all, type: "active" });
  };

  const actions = (
    <>
      <Button variant="outline" size="icon" onClick={refresh} disabled={refreshing} title="Refresh">
        <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
      </Button>
      <ScheduleJobDialog />
      <AddJobDialog />
    </>
  );

  const description = j.lastRefreshed
    ? `Updated ${formatRelativeTime(j.lastRefreshed)}${refreshing ? " · refreshing…" : ""}`
    : undefined;

  /** The table's frame, for the states in which there is no table yet. */
  const framed = (body: ReactNode) => (
    <Section title={jobsTitle(j.filter.state)}>
      <Card className="gap-0 overflow-hidden p-0">{body}</Card>
    </Section>
  );

  return (
    <PageLayout title="Jobs" description={description} actions={actions} maxWidth="7xl">
      <JobsStats filter={j.filter} />

      <JobsFilters filter={j.filter} />

      <QueryView
        query={j.jobs}
        subject="jobs"
        loading={framed(<JobsTableSkeleton />)}
        error={({ title, message, retry }) =>
          framed(<ErrorState title={title} description={message} onRetry={retry} />)
        }
      >
        {({ jobs, total }) => (
          <JobsTable
            // Remounting per filter and page clears the row selection.
            key={j.filter.filterKey}
            jobs={jobs}
            total={total}
            state={j.filter.state}
            page={j.filter.page}
            onPage={j.filter.goToPage}
          />
        )}
      </QueryView>

      <ScheduledJobsPanel />
    </PageLayout>
  );
}
