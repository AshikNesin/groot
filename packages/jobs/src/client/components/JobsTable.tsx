import { Button } from "@groot/ui/button";
import { Card } from "@groot/ui/card";
import { Checkbox } from "@groot/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@groot/ui/dropdown-menu";
import { EmptyState, ErrorState } from "@groot/ui/empty-state";
import { tableColumnHeaderClass } from "@groot/ui/table";
import { listRowGridClass } from "@groot/ui/list-row";
import { StatusBadge } from "@groot/ui";
import { cn } from "@groot/ui/lib/utils";
import { Section } from "@groot/shell/components/layout/Section";
import { formatDuration, formatLocaleDateTime, formatRelativeTime } from "@groot/shell/lib/utils";
import { formatJobId } from "@groot/jobs/client/utils";
import type { Job } from "@groot/jobs/client/types";
import type { JobsQueryPatch } from "@groot/jobs/client/constants";
import { JOB_ACTION_UI, stateLabel } from "@groot/jobs/client/constants";
import { useJobActions } from "@groot/jobs/client/useJobActions";
import { allowedJobActions } from "../../lifecycle";
import { JobsTableSkeleton } from "./skeletons";

import { ChevronRight, FileText, MoreVertical, Play, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

function formatJobDuration(start: string | null, end: string | null): string {
  if (!start || !end) return "N/A";
  return formatDuration(start, end);
}

type QueryParams = {
  state: string;
  page: number;
};

type Props = {
  jobs: Job[];
  loading: boolean;
  total: number;
  error?: string | null;
  onErrorRetry?: () => void;
  queryParams: QueryParams;
  setQueryParams: (patch: JobsQueryPatch) => void;
  selectedJobs: Set<string>;
  toggleJobSelection: (queueName: string, jobId: string) => void;
  toggleSelectAll: () => void;
  clearSelection: () => void;
};

/** Jobs list: bulk-action bar + desktop grid table + mobile cards + pagination. */
export function JobsTable({
  jobs,
  loading,
  total,
  error,
  onErrorRetry,
  queryParams,
  setQueryParams,
  selectedJobs,
  toggleJobSelection,
  toggleSelectAll,
  clearSelection,
}: Props) {
  const { run, rerunMany, purge } = useJobActions();
  const handleBulkRerun = async () => {
    const targets = [...selectedJobs].map((key) => {
      const { queueName, jobId } = JSON.parse(key) as { queueName: string; jobId: string };
      return { name: queueName, id: jobId };
    });
    if (await rerunMany(targets)) clearSelection();
  };
  const pageSize = 50;

  const sectionActions = (
    <>
      {selectedJobs.size > 0 && (
        <Button variant="outline" size="sm" onClick={() => void handleBulkRerun()}>
          <Play className="size-3.5" />
          Rerun {selectedJobs.size}
        </Button>
      )}
      {queryParams.state !== "all" && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void purge(queryParams.state)}
          className="text-destructive hover:text-destructive"
        >
          <Trash2 className="size-3.5" />
          Purge {stateLabel(queryParams.state)}
        </Button>
      )}
    </>
  );

  return (
    <Section
      title={queryParams.state === "all" ? "All jobs" : `${stateLabel(queryParams.state)} jobs`}
      meta={`${jobs.length} of ${total}`}
      actions={sectionActions}
    >
      <div className="space-y-3">
        <Card className="gap-0 overflow-hidden p-0">
          {error && jobs.length === 0 ? (
            <ErrorState
              title="Couldn't load jobs"
              description={error}
              action={
                onErrorRetry && (
                  <Button variant="outline" size="sm" onClick={onErrorRetry}>
                    <RefreshCw className="size-3.5" />
                    Retry
                  </Button>
                )
              }
            />
          ) : loading && jobs.length === 0 ? (
            <JobsTableSkeleton />
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No jobs found"
              description={
                queryParams.state !== "all"
                  ? `No ${stateLabel(queryParams.state).toLowerCase()} jobs`
                  : "The queue is empty"
              }
            />
          ) : (
            <>
              {/* Desktop: CSS Grid Table */}
              <div className="hidden md:block">
                <div className="grid grid-cols-12 gap-4 border-b border-border/60 px-4 py-2.5">
                  <div className={cn(tableColumnHeaderClass, "col-span-5 flex items-center gap-3")}>
                    <Checkbox
                      checked={jobs.length > 0 && selectedJobs.size === jobs.length}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all"
                      className="size-3.5"
                    />
                    <span>Job</span>
                  </div>
                  <div className={cn(tableColumnHeaderClass, "col-span-2")}>Status</div>
                  <div className={cn(tableColumnHeaderClass, "col-span-2")}>Created</div>
                  <div className={cn(tableColumnHeaderClass, "col-span-2")}>Started</div>
                  <div className="col-span-1" />
                </div>
                <div className="divide-y divide-border/40">
                  {jobs.map((job) => (
                    <div key={job.id} className={cn("group relative", listRowGridClass)}>
                      {/* Full-row navigation link — sits above all content except
                          interactive controls (checkbox, actions) which are lifted
                          with `relative z-10`. */}
                      <Link
                        to={`/jobs/${job.name}/${job.id}`}
                        className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        aria-label={`View details for job ${job.name} (${formatJobId(job.id)})`}
                      />
                      <div className="col-span-5 flex items-center gap-3 min-w-0">
                        <Checkbox
                          checked={selectedJobs.has(
                            JSON.stringify({ queueName: job.name, jobId: job.id }),
                          )}
                          onCheckedChange={() => toggleJobSelection(job.name, job.id)}
                          aria-label={`Select job ${job.name} (${formatJobId(job.id)})`}
                          className="relative z-10 size-3.5"
                        />
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">{job.name}</div>
                          <div className="truncate font-mono text-xs text-muted-foreground">
                            {formatJobId(job.id)}
                          </div>
                        </div>
                      </div>
                      <div className="col-span-2">
                        <StatusBadge status={job.state} />
                      </div>
                      <div
                        className="col-span-2 text-muted-foreground"
                        title={job.createdAt ? formatLocaleDateTime(job.createdAt) : "N/A"}
                      >
                        {job.createdAt ? formatRelativeTime(job.createdAt) : "N/A"}
                      </div>
                      <div
                        className="col-span-2 text-muted-foreground"
                        title={job.startedAt ? formatLocaleDateTime(job.startedAt) : "N/A"}
                      >
                        {job.startedAt ? formatRelativeTime(job.startedAt) : "—"}
                      </div>
                      <div className="col-span-1 flex items-center justify-end gap-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="relative z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <MoreVertical className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {allowedJobActions(job.state).map((action) => {
                              const { label, icon: Icon, destructive } = JOB_ACTION_UI[action];
                              return (
                                <DropdownMenuItem
                                  key={action}
                                  onClick={() => void run(action, job)}
                                  className={
                                    destructive
                                      ? "text-destructive focus:text-destructive"
                                      : undefined
                                  }
                                >
                                  <Icon className="size-3.5" />
                                  {label}
                                </DropdownMenuItem>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mobile: Card View */}
              <div className="md:hidden divide-y divide-border/40">
                {jobs.map((job) => (
                  <Link
                    key={job.id}
                    to={`/jobs/${job.name}/${job.id}`}
                    className="block space-y-2 px-4 py-3 active:bg-muted/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <div className="font-medium text-sm truncate">{job.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground mt-0.5 truncate">
                            {formatJobId(job.id)}
                          </div>
                        </div>
                      </div>
                      <StatusBadge status={job.state} />
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      <div>
                        <span className="text-muted-foreground">Created</span>
                        <div className="font-medium mt-0.5">
                          {job.createdAt ? formatRelativeTime(job.createdAt) : "N/A"}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Started</span>
                        <div className="font-medium mt-0.5">
                          {job.startedAt ? formatRelativeTime(job.startedAt) : "—"}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Retries</span>
                        <div className="font-medium mt-0.5">
                          {job.retryCount}/{job.retryLimit}
                        </div>
                      </div>
                      {job.startedAt && (
                        <div>
                          <span className="text-muted-foreground">Duration</span>
                          <div className="font-medium mt-0.5">
                            {formatJobDuration(job.startedAt, job.completedAt)}
                          </div>
                        </div>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </Card>

        {/* Pagination */}
        {total > pageSize && (
          <div className="flex justify-between items-center">
            <div className="text-xs text-muted-foreground">
              Page {queryParams.page + 1} of {Math.ceil(total / pageSize)}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQueryParams({ page: Math.max(0, queryParams.page - 1) })}
                disabled={queryParams.page === 0}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQueryParams({ page: queryParams.page + 1 })}
                disabled={(queryParams.page + 1) * pageSize >= total}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
