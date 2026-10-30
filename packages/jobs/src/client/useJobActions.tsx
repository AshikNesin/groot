import { jobsApi } from "./api";
import { jobsKeys } from "./constants";
import { formatJobId, withJobToast } from "./utils";
import type { Job, JobAction } from "./types";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useConfirm } from "@groot/ui/primitives";

type JobRef = Pick<Job, "id" | "name">;

const STATE_CHANGES = {
  retry: { call: jobsApi.retryJob, success: "Job has been queued for retry" },
  resume: { call: jobsApi.resumeJob, success: "Job has been resumed" },
  cancel: { call: jobsApi.cancelJob, success: "Job has been cancelled" },
} satisfies Partial<Record<JobAction, unknown>>;

/**
 * Runs a lifecycle action on one job with the dashboard's standard behaviour:
 * delete asks for confirmation, every action toasts its outcome, and the
 * list, the stats and the job's detail query refetch afterwards.
 */
export function useJobActions({ onDeleted }: { onDeleted?: () => void } = {}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: jobsKeys.list });
    void queryClient.invalidateQueries({ queryKey: jobsKeys.stats });
  };

  const run = async (action: JobAction, job: JobRef): Promise<void> => {
    if (action === "rerun") {
      return withJobToast(
        () => jobsApi.rerunJob(job.name, job.id),
        (result) => (
          <span>
            Job re-run created.{" "}
            <Link
              to={`/jobs/${result.queueName}/${result.newJobId}`}
              className="underline font-medium hover:text-foreground"
            >
              View new job ({formatJobId(result.newJobId)})
            </Link>
          </span>
        ),
        "Failed to re-run job",
        refreshLists,
      );
    }

    if (action === "delete") {
      const confirmed = await confirm({
        title: `Delete job ${job.name} (${formatJobId(job.id)})?`,
        description: "This permanently deletes the job and cannot be undone.",
        confirmLabel: "Delete",
        destructive: true,
      });
      if (!confirmed) return;
      return withJobToast(
        () => jobsApi.deleteJob(job.name, job.id),
        () => "Job has been deleted",
        "Failed to delete job",
        () => {
          onDeleted?.();
          queryClient.removeQueries({ queryKey: jobsKeys.detail(job.id) });
          refreshLists();
        },
      );
    }

    const { call, success } = STATE_CHANGES[action];
    return withJobToast(
      () => call(job.name, job.id),
      () => success,
      `Failed to ${action} job`,
      () => {
        refreshLists();
        void queryClient.invalidateQueries({ queryKey: jobsKeys.detail(job.id) });
      },
    );
  };

  return { run };
}
