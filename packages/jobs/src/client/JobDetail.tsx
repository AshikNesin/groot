import { Button } from "@groot/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@groot/ui/card";
import { Breadcrumbs } from "@groot/ui/breadcrumb";
import { ErrorState } from "@groot/ui/empty-state";
import { Skeleton } from "@groot/ui/loading-skeleton";
import { DataField, DataFields } from "@groot/ui/display";
import { monoClass } from "@groot/ui/typography";
import { StatusBadge } from "@groot/ui/status-badge";
import { PageContainer } from "@groot/shell/components/layout/PageContainer";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { QueryView } from "@groot/shell/lib/query-view";
import { JobActions } from "./components/JobActions";
import { JobJsonBlock } from "./components/JobJsonBlock";
import { JobLogs } from "./components/JobLogs";
import { JobOverview } from "./components/JobOverview";
import { JobDetailSkeleton } from "./components/skeletons";
import type { Job, JobLog } from "./types";
import { useJobDetail } from "./useJobDetail";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

export function JobDetail() {
  const navigate = useNavigate();
  return (
    <QueryView
      query={useJobDetail()}
      subject="the job"
      loading={
        <PageContainer maxWidth="5xl">
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <Skeleton className="h-4 w-10" />
            <ChevronRight className="size-3.5" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="mt-4">
            <JobDetailSkeleton />
          </div>
        </PageContainer>
      }
      error={({ title, message, gone, retry }) => (
        <PageContainer maxWidth="5xl">
          <Button variant="ghost" onClick={() => void navigate("/jobs")} className="mb-4 -ml-2">
            <ArrowLeft className="size-4" />
            Back to Jobs
          </Button>
          {gone ? (
            <ErrorState title="Job not found" description={message} />
          ) : (
            <ErrorState title={title} description={message} onRetry={retry} />
          )}
        </PageContainer>
      )}
    >
      {({ job, logs }) => <LoadedJob job={job} logs={logs} />}
    </QueryView>
  );
}

function LoadedJob({ job, logs }: { job: Job; logs: JobLog[] }) {
  const navigate = useNavigate();
  const actions = <JobActions job={job} onDeleted={() => void navigate("/jobs")} />;

  const breadcrumb = (
    <Breadcrumbs page={job.name}>
      <Link to="/jobs">Jobs</Link>
    </Breadcrumbs>
  );

  return (
    <PageLayout
      maxWidth="5xl"
      title={job.name}
      titleAdornment={<StatusBadge status={job.state} />}
      description={<span className="truncate font-mono text-xs">{job.id}</span>}
      breadcrumb={breadcrumb}
      actions={actions}
    >
      <JobOverview job={job} />

      <JobJsonBlock label="Data" value={job.data} />

      {job.output != null && <JobJsonBlock label="Output" value={job.output} />}

      {/* Error Details */}
      {job.error && (
        <Card>
          <CardHeader>
            <CardTitle className="text-destructive">Error</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl bg-destructive/10 p-4 text-xs text-destructive">
              {job.error}
            </pre>
          </CardContent>
        </Card>
      )}

      {/* Singleton Info */}
      {job.singletonKey && (
        <Card>
          <CardHeader>
            <CardTitle>Singleton</CardTitle>
          </CardHeader>
          <CardContent>
            <DataFields columns={2}>
              <DataField label="Key" valueClassName={monoClass}>
                {job.singletonKey}
              </DataField>
            </DataFields>
          </CardContent>
        </Card>
      )}

      <JobLogs logs={logs} />
    </PageLayout>
  );
}
