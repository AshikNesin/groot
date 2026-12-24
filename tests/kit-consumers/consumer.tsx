/**
 * Compiled consumer fixture for the shipped kit surface.
 *
 * This file is what a child project's code looks like. `pnpm typecheck:kit`
 * compiles it, so deleting a public kit export breaks CI the same way it
 * broke downstream projects in f191f76. Imports below cover the capabilities
 * restored by 9e5602a plus every entrypoint the import census in
 * evidence/architecture-audit.md records as consumed downstream
 * (groot in-repo importers and the finance app). Every @groot/ui and
 * @groot/jobs subpath here is also an explicit entrypoint in the package's
 * exports map; scripts/check-kit-exports.ts fails when the two lists drift.
 *
 * Types are exercised, not just imported: typeof checks, type annotations,
 * and light call signatures. The fixture is never executed.
 */

import type { ReactNode } from "react";
import { z } from "zod";

// The seven capabilities restored by 9e5602a on demonstrated child demand.
import { Alert, AlertTitle, AlertDescription } from "@groot/ui/alert";
import { Pagination, PaginationContent } from "@groot/ui/pagination";
import { Select, SelectTrigger, SelectValue } from "@groot/ui/select";
import { Tooltip, TooltipProvider } from "@groot/ui/tooltip";
import { addBreadcrumb, logPerformance, logger, type Breadcrumb } from "@groot/core/logger";
import { copyFile } from "@groot/core/storage/storage.service";

// Every other explicit @groot/ui entrypoint (census: groot apps/packages,
// tests, and the finance app).
import { Badge } from "@groot/ui/badge";
import { Breadcrumb as UiBreadcrumb, Breadcrumbs } from "@groot/ui/breadcrumb";
import { Button, type ButtonProps } from "@groot/ui/button";
import { Card, CardContent } from "@groot/ui/card";
import { Checkbox } from "@groot/ui/checkbox";
import { Command, CommandInput } from "@groot/ui/command";
import { CommandMenu, CommandMenuDialog, type CommandMenuItemData } from "@groot/ui/command-menu";
import { Dialog, DialogContent } from "@groot/ui/dialog";
import { DataField, DataFields } from "@groot/ui/display";
import { DropdownMenu, DropdownMenuTrigger } from "@groot/ui/dropdown-menu";
import { EmptyState, ErrorState } from "@groot/ui/empty-state";
import { Form, Field } from "@groot/ui/form";
import { formatShortcut, isEditable, useHotkey, type HotkeyOptions } from "@groot/ui/hotkeys";
import { Input } from "@groot/ui/input";
import { InputGroup } from "@groot/ui/input-group";
import { Label } from "@groot/ui/label";
import { cn } from "@groot/ui/lib/utils";
import { listRowClass, listRowGridClass } from "@groot/ui/list-row";
import { Skeleton, SkeletonList } from "@groot/ui/loading-skeleton";
import { LoadingSpinner, LoadingState } from "@groot/ui/loading-spinner";
// @groot/ui primitives (alert-dialog, confirm) and the package barrel sides of jobs.
import { ConfirmProvider, useConfirm } from "@groot/ui/primitives";
import { AlertDialog, AlertDialogAction } from "@groot/ui/primitives/alert-dialog";
import { type ConfirmOptions } from "@groot/ui/primitives/confirm";
import { GrootUIProvider } from "@groot/ui/provider";
import { Toaster } from "@groot/ui/sonner";
import { StatTile } from "@groot/ui/stat-tile";
import { StatusBadge, type StatusVariant } from "@groot/ui/status-badge";
import { Table, TableBody } from "@groot/ui/table";
import { Tabs, TabsList } from "@groot/ui/tabs";
import { Textarea } from "@groot/ui/textarea";
import { Text } from "@groot/ui/typography";
import { useBackToClose } from "@groot/ui/use-back-to-close";
import { FluidHighlight, spring, useModalPresence } from "@groot/ui/motion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@groot/ui/collapsible";
import { ContextMenu, ContextMenuContent, ContextMenuItem } from "@groot/ui/context-menu";
import { Item, ItemContent, ItemTitle } from "@groot/ui/item";
import { SearchSelect } from "@groot/ui/search-select";
import { Switch } from "@groot/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@groot/ui/toggle-group";

// The @groot/ui barrel, alongside the subpaths above.
import { Button as ButtonFromBarrel, Toaster as ToasterFromBarrel } from "@groot/ui";

// @groot/jobs server surface.
import { addJob as addJobFromBarrel, runTick, type JobHandler } from "@groot/jobs/server";
import {
  JOB_STATES,
  allowedJobActions,
  canApplyJobAction,
  type JobAction,
} from "@groot/jobs/lifecycle";
import { jobs as jobsTable, type Job as JobRow } from "@groot/jobs/server/schema";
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
import { defaultJobOptions } from "@groot/jobs/server/config";
import { defineJob, type JobDefinition } from "@groot/jobs/server/define";
import { getJobs } from "@groot/jobs/server/queries";
import { addJob, scheduleJob, deleteJob } from "@groot/jobs/server/queue";
import { registerJobHandler, startWorkers, stopWorkers } from "@groot/jobs/server/worker";
import { housekeeping, jobRunner, nextCronRun, type JobRunner } from "@groot/jobs/server/tick";
import {
  createJobTransitions,
  jobNotFound,
  type JobTransitions,
} from "@groot/jobs/server/transitions";
import { createJobLogger, flushJobLogs } from "@groot/jobs/server/logger";
import { jobRoutes } from "@groot/jobs/server/routes";
import { createJobSchema } from "@groot/jobs/server/validation";
import { jobsApi, Jobs, JobDetail } from "@groot/jobs/client";
import { jobsApi as jobsApiFromModule } from "@groot/jobs/client/api";
import { JobDetail as JobDetailPage } from "@groot/jobs/client/JobDetail";
import { Jobs as JobsPage } from "@groot/jobs/client/Jobs";
import { type Job, type JobStats, type JobName } from "@groot/jobs/client/types";
import { formatJobId, parseJobData, withJobToast } from "@groot/jobs/client/utils";
import { STATE_TABS } from "@groot/jobs/client/constants";
import { JobJsonBlock } from "@groot/jobs/client/components/JobJsonBlock";
import { JobsTable } from "@groot/jobs/client/components/JobsTable";
import { JobLogs } from "@groot/jobs/client/components/JobLogs";
import { JobsFilters } from "@groot/jobs/client/components/JobsFilters";
import { JobsStats } from "@groot/jobs/client/components/JobsStats";
import { JobActions } from "@groot/jobs/client/components/JobActions";
import { JobOverview } from "@groot/jobs/client/components/JobOverview";
import { JobTypeSelect } from "@groot/jobs/client/components/JobTypeSelect";
import { AddJobDialog } from "@groot/jobs/client/components/AddJobDialog";
import { ScheduleJobDialog } from "@groot/jobs/client/components/ScheduleJobDialog";
import { JobDataEditor } from "@groot/jobs/client/components/JobDataEditor";
import { ScheduledJobsPanel } from "@groot/jobs/client/components/ScheduledJobsPanel";
import { JobsTableSkeleton } from "@groot/jobs/client/components/skeletons";
import { useJobs } from "@groot/jobs/client/useJobs";
import { useJobsFilter, type JobsFilter } from "@groot/jobs/client/useJobsFilter";
import { jobsKeys, useAvailableJobs } from "@groot/jobs/client/queries";
import { useJobActions } from "@groot/jobs/client/useJobActions";
import { useJobDetail } from "@groot/jobs/client/useJobDetail";

// @groot/shell pages, transport, and state.
import { Layout } from "@groot/shell/components/Layout";
import type { CommandGroupEntry } from "@groot/shell/components/CommandPalette";
import { ShellProvider, type ShellConfig } from "@groot/shell/lib/shell-config";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { PageContainer } from "@groot/shell/components/layout/PageContainer";
import { apiClient, type ApiResponse } from "@groot/shell/lib/api";
import { formatRelativeTime } from "@groot/shell/lib/utils";
import { useAuthStore } from "@groot/shell/store/auth";
import { useStorageFiles, type StorageFile } from "@groot/shell/pages/storage/hooks/useStorage";
import { useAppSettings, type AppSetting } from "@groot/shell/hooks/useAppSettings";
import { useAppSettingsData } from "@groot/shell/hooks/useAppSettingsData";
import { useSettingDraft } from "@groot/shell/hooks/useSettingDraft";
import { useToastMutation } from "@groot/shell/hooks/useToastMutation";
import {
  createShellQueryClient,
  ShellQueryProvider,
  SHELL_QUERY_DEFAULTS,
} from "@groot/shell/lib/query-client";
import { describeError, toastError, useAction, type ActionResult } from "@groot/shell/lib/feedback";
// Shell pages and guards an app mounts as routes (or leaves out).
import { Login } from "@groot/shell/pages/auth/Login";
import { Setup } from "@groot/shell/pages/auth/Setup";
import { useSetupStatus } from "@groot/shell/hooks/useSetupStatus";
import { Settings } from "@groot/shell/pages/settings/Settings";
import { Storage } from "@groot/shell/pages/storage/Storage";
import { ProtectedRoute } from "@groot/shell/components/ProtectedRoute";

// @groot/core database singleton, errors, config, kv.
import { db, users, type Database, type User } from "@groot/core/database";
import { HttpError, type HttpErrorOutput } from "@groot/core/errors";
import { config, defineConfig, type AppConfig as CoreConfig } from "@groot/core/config";
import { kv } from "@groot/core/kv";
import { getContentType, sanitizeFileName } from "@groot/core/storage/storage.utils";
import type { FileInfo } from "@groot/core/storage/storage.service";

// @groot/ai: the barrel and its explicit subpaths.
import {
  AI,
  AIClient,
  buildProviders,
  createModelCatalog,
  createModels,
  definePrompt,
  gatewayAccount,
  getModelCapabilities,
  maxReasoningEffort,
  toPiContext,
  zodToSchema,
  type ModelConfig,
  type PromptDefinition,
  type PromptMessage,
  type RoleSpecs,
} from "@groot/ai";
import { AIClient as AIClientFromModule, type CompleteParams } from "@groot/ai/client";
import {
  getModelCapabilities as capabilitiesFromModule,
  type ModelCapabilities,
} from "@groot/ai/capabilities";
import { toPiContext as toPiContextFromModule } from "@groot/ai/messages";
import { definePrompt as definePromptFromModule } from "@groot/ai/prompt";
import { zodToSchema as zodToSchemaFromModule } from "@groot/ai/schema";
import { detectEndpoint, discoverModels, PROVIDER_TEMPLATES } from "@groot/ai/discovery";
import { createFauxAI, type FauxResponseStep } from "@groot/ai/testing";
import type { ModelProvider, Schema } from "@groot/ai/types";

// typeof checks: the imported values carry the shapes downstream code relies on.
const checks = {
  restoredKit: [Alert, Pagination, Select, Tooltip, addBreadcrumb, logPerformance, copyFile],
  uiBarrel: [ButtonFromBarrel, ToasterFromBarrel, Form, Field],
  uiMotion: [FluidHighlight, spring.slow, useModalPresence],
  uiHotkeys: [formatShortcut, isEditable, useHotkey, useBackToClose],
  uiKit: [
    Badge,
    UiBreadcrumb,
    Breadcrumbs,
    Button,
    Card,
    Checkbox,
    Command,
    CommandInput,
    CommandMenu,
    CommandMenuDialog,
    Dialog,
    DialogContent,
    DataField,
    DropdownMenu,
    DropdownMenuTrigger,
    EmptyState,
    ErrorState,
    Input,
    InputGroup,
    Label,
    cn,
    listRowClass,
    listRowGridClass,
    Skeleton,
    SkeletonList,
    LoadingSpinner,
    LoadingState,
    ConfirmProvider,
    AlertDialog,
    AlertDialogAction,
    GrootUIProvider,
    Toaster,
    StatTile,
    StatusBadge,
    Table,
    TableBody,
    Tabs,
    TabsList,
    Textarea,
    Text,
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    Item,
    ItemContent,
    ItemTitle,
    SearchSelect,
    Switch,
    ToggleGroup,
    ToggleGroupItem,
  ],
  jobsServer: [
    addJobFromBarrel,
    runTick,
    JOB_STATES,
    allowedJobActions,
    canApplyJobAction,
    jobsTable,
    defaultJobOptions,
    defineJob,
    getJobs,
    createJobSchema,
    registerJobHandler,
    startWorkers,
    stopWorkers,
    addJob,
    scheduleJob,
    deleteJob,
    housekeeping,
    nextCronRun,
    jobRunner,
    createJobTransitions,
    jobNotFound,
    createJobLogger,
    flushJobLogs,
    jobRoutes,
  ],
  jobsClient: [
    jobsApi,
    jobsApiFromModule,
    Jobs,
    JobsPage,
    JobDetail,
    JobDetailPage,
    formatJobId,
    parseJobData,
    withJobToast,
    JobJsonBlock,
    JobsTable,
    JobLogs,
    JobsFilters,
    JobsStats,
    JobActions,
    JobOverview,
    JobTypeSelect,
    AddJobDialog,
    ScheduleJobDialog,
    JobDataEditor,
    ScheduledJobsPanel,
    JobsTableSkeleton,
    useJobs,
    useJobsFilter,
    useJobActions,
    useJobDetail,
    useAvailableJobs,
    jobsKeys,
    STATE_TABS,
  ],
  shellPages: [Login, Setup, useSetupStatus, Settings, Storage, ProtectedRoute],
  shell: [
    Layout,
    PageLayout,
    PageContainer,
    apiClient,
    formatRelativeTime,
    useAuthStore,
    useStorageFiles,
    useAppSettings,
    useAppSettingsData,
    useSettingDraft,
    useToastMutation,
    createShellQueryClient,
    ShellQueryProvider,
    describeError,
    toastError,
    useAction,
  ],
  core: [db, users, HttpError, config, defineConfig, kv, getContentType, sanitizeFileName, logger],
  ai: [
    AI,
    AIClient,
    AIClientFromModule,
    definePrompt,
    definePromptFromModule,
    getModelCapabilities,
    capabilitiesFromModule,
    maxReasoningEffort,
    buildProviders,
    createModelCatalog,
    createModels,
    gatewayAccount,
    detectEndpoint,
    discoverModels,
    PROVIDER_TEMPLATES,
    toPiContext,
    toPiContextFromModule,
    zodToSchema,
    zodToSchemaFromModule,
    createFauxAI,
  ],
};
export { checks };

// Signatures and types a child project would actually write.
addBreadcrumb("sync", "fixture compiled", "info", { fixture: true });
logPerformance({ operation: "fixture-compile", duration: 1 });

const handler: JobHandler<{ id: number }, { ok: boolean }> = async (
  job: JobContext<{ id: number }>,
) => {
  job.logger.info({ id: job.data.id }, "fixture handler");
  return { ok: true };
};
void handler;
const sendOptions: SendJobOptions = { retryLimit: 1, delaySeconds: 5, singletonKey: "fixture" };
void sendOptions;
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
void jobRow;
const runner: JobRunner = jobRunner;
const transitions: JobTransitions = runner.transitions;
const rerunCopy: Promise<JobRow> = transitions.apply("0", { type: "rerun" });
const tickOutcome: Promise<JobRow | null> = transitions.apply(jobRow, { type: "succeed" });
void [rerunCopy, tickOutcome];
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
void jobName;
const response: ApiResponse<JobStats> = { success: true, data: stats };
void response;
const engine: string = "sqlite";
const breadcrumb: Breadcrumb = {
  timestamp: new Date().toISOString(),
  category: "fixture",
  message: "compiled",
  level: "info",
};
void breadcrumb;
const database: Database = db;
void database;
const userShape: Pick<User, "id" | "email"> = { id: 1, email: "kit@example.com" };
void userShape;
const uploaded: FileInfo = {
  key: "tmp/kit.txt",
  name: "kit.txt",
  size: 1,
  lastModified: new Date().toISOString(),
  isDirectory: false,
};
void uploaded;
const wireJobIds: WireJob["id"][] = ["j1"];
const wireLogLevels: WireJobLog["level"][] = ["info"];
const wireScheduleCrons: WireJobSchedule["cron"][] = ["* * * * *"];
void [wireJobIds, wireLogLevels, wireScheduleCrons];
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

// Signature and type baselines a child project relies on. Exported so the
// compiler and linter both treat each as used kit surface.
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
export const jobStates: typeof JOB_STATES = JOB_STATES;
export const failedJobActions: JobAction[] = allowedJobActions("failed");
export type ConfirmHook = ReturnType<typeof useConfirm>;
export type ButtonSize = ButtonProps["size"];
export type ConfirmOptionsShape = ConfirmOptions;
export type JobQueryShape = JobQueryResponse;
export type DashboardJob = Job;
export type JobsListFilter = JobsFilter;
export type StoredFile = StorageFile;
export type KitSetting = AppSetting;
export const shellStaleTime: number = SHELL_QUERY_DEFAULTS.queries.staleTime;
export const offlineWording: string = describeError(new TypeError("Failed to fetch"), "fallback");
export type KitActionResult = ActionResult<AppSetting>;
export type AppConfig = CoreConfig;
export const jobStatesProbed: boolean = jobStates !== undefined;
export const confirmHookShape: string = typeof useConfirm();

function KitConsumerPage({ children }: { children: ReactNode }) {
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
              <Text variant="title">Kit surface</Text>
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
  const appSettings = useAppSettings();
  const hotkeyOptions: HotkeyOptions = { scope: "global", inFields: false };
  useHotkey("mod+shift+k", () => undefined, hotkeyOptions);
  const settingsData = useAppSettingsData();
  const draft = useSettingDraft(settingsData.get("theme"));
  const createSetting = useAction((key: string) => settingsData.create(key), {
    success: (created) => `Created ${created.key}`,
    errorTitle: "Create failed",
    fallback: "Unable to create setting",
  });
  void confirm;
  void storageFiles;
  void appSettings;
  void draft.isDirty;
  void createSetting.run;
  return <KitConsumerPage>consumer fixture compiled</KitConsumerPage>;
}
