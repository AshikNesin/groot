/**
 * A child project's code, compiled against the kit by `pnpm typecheck:kit`.
 * It never runs.
 *
 * Add a use here when a child depends on its shape: the props of a component,
 * the type arguments of a generic, the arguments of a call. A new entrypoint
 * needs no line here. This project's tsconfig compiles every file under
 * packages/<name>/src, and scripts/check-kit-exports.ts fails when an
 * exported name disappears.
 */

import type { ReactNode } from "react";
import { z } from "zod";

import { Alert, AlertTitle, AlertDescription } from "@groot/ui/alert";
import { Pagination, PaginationContent } from "@groot/ui/pagination";
import { Select, SelectTrigger, SelectValue } from "@groot/ui/select";
import { Tooltip, TooltipProvider } from "@groot/ui/tooltip";
import { Badge } from "@groot/ui/badge";
import { Breadcrumbs } from "@groot/ui/breadcrumb";
import { Button, type ButtonProps } from "@groot/ui/button";
import { Card, CardContent } from "@groot/ui/card";
import { type CommandMenuItemData } from "@groot/ui/command-menu";
import { DataField, DataFields } from "@groot/ui/display";
import { useHotkey, type HotkeyOptions } from "@groot/ui/hotkeys";
import { cn } from "@groot/ui/lib/utils";
import { listRowClass, listRowGridClass } from "@groot/ui/list-row";
import { useConfirm } from "@groot/ui/primitives";
import { type ConfirmOptions } from "@groot/ui/primitives/confirm";
import { GrootUIProvider } from "@groot/ui/provider";
import { StatusBadge, type StatusVariant } from "@groot/ui/status-badge";
import { Text } from "@groot/ui/typography";
import { spring } from "@groot/ui/motion";

import { type JobHandler } from "@groot/jobs/server";
import { allowedJobActions, type JobAction } from "@groot/jobs/lifecycle";
import { type Job as JobRow } from "@groot/jobs/server/schema";
import {
  type JobContext,
  type JobQueryResponse,
  type SendJobOptions,
} from "@groot/jobs/server/types";
import {
  type Job as WireJob,
  type JobLog as WireJobLog,
  type JobSchedule as WireJobSchedule,
} from "@groot/jobs/server/wire-types";
import { defineJob, type JobDefinition } from "@groot/jobs/server/define";
import { jobRunner, type JobRunner } from "@groot/jobs/server/tick";
import { type JobTransitions } from "@groot/jobs/server/transitions";
import { type Job, type JobStats, type JobName } from "@groot/jobs/client/types";
import { type JobsFilter } from "@groot/jobs/client/useJobsFilter";

import { Layout } from "@groot/shell/components/Layout";
import type { CommandGroupEntry } from "@groot/shell/components/CommandPalette";
import { ShellProvider, type ShellConfig } from "@groot/shell/lib/shell-config";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { type ApiResponse } from "@groot/shell/lib/api";
import { useStorageFiles, type StorageFile } from "@groot/shell/pages/storage/hooks/useStorage";
import { useAppSettingsData, type AppSetting } from "@groot/shell/hooks/useAppSettingsData";
import { useSettingDraft } from "@groot/shell/hooks/useSettingDraft";
import { SHELL_QUERY_DEFAULTS } from "@groot/shell/lib/query-client";
import { describeError, useAction, type ActionResult } from "@groot/shell/lib/feedback";
import { QueryView } from "@groot/shell/lib/query-view";

import { db, type Database, type User } from "@groot/core/database";
import { type HttpErrorOutput } from "@groot/core/errors";
import { addBreadcrumb, logPerformance, type Breadcrumb } from "@groot/core/logger";
import { type AppConfig as CoreConfig } from "@groot/core/config";
import type { FileInfo } from "@groot/core/storage/storage.service";

import {
  type ModelConfig,
  type PromptDefinition,
  type PromptMessage,
  type RoleSpecs,
} from "@groot/ai";
import { type CompleteParams } from "@groot/ai/client";
import { type ModelCapabilities } from "@groot/ai/capabilities";
import { type FauxResponseStep } from "@groot/ai/testing";
import type { ModelProvider, Schema } from "@groot/ai/types";

// Signatures and types a child project would actually write.
addBreadcrumb("sync", "fixture compiled", "info", { fixture: true });
logPerformance({ operation: "fixture-compile", duration: 1 });

const handler: JobHandler<{ id: number }, { ok: boolean }> = async (
  job: JobContext<{ id: number }>,
) => {
  job.logger.info({ id: job.data.id }, "fixture handler");
  return { ok: true };
};
export const kitHandler = handler;
const sendOptions: SendJobOptions = { retryLimit: 1, delaySeconds: 5, singletonKey: "fixture" };
export const kitSendOptions = sendOptions;
const jobRow: JobRow = {
  id: "0",
  name: "example",
  data: {},
  state: "created",
  priority: 1,
  retryLimit: 0,
  retryCount: 0,
  retryDelay: 0,
  runAt: new Date(0),
  startedAt: null,
  completedAt: null,
  createdAt: new Date(0),
  output: null,
  error: null,
  singletonKey: null,
};
export const kitJobRow = jobRow;
const runner: JobRunner = jobRunner;
const transitions: JobTransitions = runner.transitions;
const rerunCopy: Promise<JobRow> = transitions.apply("0", { type: "rerun" });
const tickOutcome: Promise<JobRow | null> = transitions.apply(jobRow, { type: "succeed" });
export const kitTransitions = [rerunCopy, tickOutcome];
const jobPayload = z.strictObject({ userId: z.number(), dryRun: z.boolean().default(false) });
export const kitJob: JobDefinition<typeof jobPayload> = defineJob(
  "kit-job",
  jobPayload,
  (job) => job.data.dryRun,
);
export const queueKitJob = (): Promise<string> => kitJob.enqueue({ userId: 1 }, { priority: 1 });
const stats: JobStats = {
  active: 0,
  created: 1,
  failed: 0,
  completed: 0,
  cancelled: 0,
};
const jobName: JobName = "example.job";
export const kitJobName = jobName;
const response: ApiResponse<JobStats> = { success: true, data: stats };
export const kitResponse = response;
const engine: string = "sqlite";
const breadcrumb: Breadcrumb = {
  timestamp: new Date().toISOString(),
  category: "fixture",
  message: "compiled",
  level: "info",
};
export const kitBreadcrumb = breadcrumb;
const database: Database = db;
export const kitDatabase = database;
const userShape: Pick<User, "id" | "email"> = { id: 1, email: "kit@example.com" };
export const kitUserShape = userShape;
const uploaded: FileInfo = {
  key: "tmp/kit.txt",
  name: "kit.txt",
  size: 1,
  lastModified: new Date().toISOString(),
  isDirectory: false,
};
export const kitUploaded = uploaded;
const wireJobIds: WireJob["id"][] = ["j1"];
const wireLogLevels: WireJobLog["level"][] = ["info"];
const wireScheduleCrons: WireJobSchedule["cron"][] = ["* * * * *"];
export const kitWire = [wireJobIds, wireLogLevels, wireScheduleCrons];
const status: StatusVariant = "info";
const shellConfig: ShellConfig = {
  brand: { label: "Kit", to: "/" },
  nav: [{ label: "Kit", to: "/kit", primary: true }],
};
export const commandMenuItems: CommandMenuItemData[] = [
  { value: "compile", label: "Compile", description: "Build the kit", shortcut: "mod+b" },
];
const commandGroups: CommandGroupEntry[] = [
  { heading: "Kit", items: [{ label: "Compile", onSelect: () => undefined }] },
];

// Exported so the compiler and the linter treat each one as used.
export type JobHandlerPrompt = PromptDefinition<string, JobStats>;
export type AiMessage = PromptMessage;
export type AiModelConfig = ModelConfig;
export type AiRoles = RoleSpecs<"writer" | "reader">;
export type AiProvider = ModelProvider;
export type AiSchema = Schema;
export type AiCapabilities = ModelCapabilities;
export type AiComplete = CompleteParams;
export type AiFauxStep = FauxResponseStep;
export type ErrorShape = HttpErrorOutput["code"];
export const failedJobActions: JobAction[] = allowedJobActions("failed");
export type ConfirmHook = ReturnType<typeof useConfirm>;
export type ButtonSize = ButtonProps["size"];
export type ConfirmOptionsShape = ConfirmOptions;
export type JobQueryShape = JobQueryResponse;
export type DashboardJob = Job;
export type JobsListFilter = JobsFilter;
export type StoredFile = StorageFile;
export type KitSetting = AppSetting;
export const slowSpring = spring.slow;
export const shellStaleTime: number = SHELL_QUERY_DEFAULTS.queries.staleTime;
export const offlineWording: string = describeError(new TypeError("Failed to fetch"), "fallback");
export type KitActionResult = ActionResult<AppSetting>;
export type AppConfig = CoreConfig;
export const confirmHookShape: string = typeof useConfirm();

function KitConsumerPage({
  children,
  dirty,
  canCreate,
  canConfirm,
}: {
  children: ReactNode;
  dirty?: boolean;
  canCreate?: boolean;
  canConfirm?: boolean;
}) {
  return (
    <GrootUIProvider>
      <TooltipProvider>
        <ShellProvider config={shellConfig}>
          <Layout header={<span />} commandGroups={commandGroups} padded={false} />
        </ShellProvider>
        <PageLayout
          title="Kit consumers"
          breadcrumb={
            <Breadcrumbs page="Kit consumers">
              <a href="/">Home</a>
            </Breadcrumbs>
          }
        >
          <Card>
            <CardContent>
              <Text variant="title">
                Kit surface {dirty ? "dirty" : "clean"} {canCreate ? "create" : ""}{" "}
                {canConfirm ? "confirm" : ""}
              </Text>
              <p className={cn(listRowClass, listRowGridClass)}>
                <Badge variant="default">fixture</Badge>
                <StatusBadge status={status} label="compiled" />
              </p>
              <DataFields>
                <DataField label="engine">{engine}</DataField>
              </DataFields>
              <Select>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </Select>
            </CardContent>
          </Card>
          <Alert>
            <AlertTitle>Kit fixture</AlertTitle>
            <AlertDescription>{children}</AlertDescription>
          </Alert>
          <Pagination>
            <PaginationContent />
          </Pagination>
          <Tooltip content="kit">
            <Button size="sm" variant="default">
              tooltip child
            </Button>
          </Tooltip>
        </PageLayout>
      </TooltipProvider>
    </GrootUIProvider>
  );
}

export function KitConsumers() {
  const confirm = useConfirm();
  const storageFiles = useStorageFiles("tmp/");
  const hotkeyOptions: HotkeyOptions = { scope: "global", inFields: false };
  useHotkey("mod+shift+k", () => undefined, hotkeyOptions);
  const settingsData = useAppSettingsData();
  const draft = useSettingDraft(null);
  const createSetting = useAction((key: string) => settingsData.create(key), {
    success: (created) => `Created ${created.key}`,
    errorTitle: "Create failed",
    fallback: "Unable to create setting",
  });
  return (
    <KitConsumerPage
      dirty={draft.isDirty}
      canCreate={typeof createSetting.run === "function"}
      canConfirm={typeof confirm === "function"}
    >
      <QueryView
        query={storageFiles}
        loading={<p>Loading</p>}
        subject="files"
        empty={<p>No files</p>}
      >
        {(files) => files.map((file) => file.name).join(", ")}
      </QueryView>
    </KitConsumerPage>
  );
}
