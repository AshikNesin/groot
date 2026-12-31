import { Button } from "@groot/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@groot/ui/card";
import { Input } from "@groot/ui/input";
import { Form, FormField } from "@groot/ui/form";
import { Skeleton, SkeletonCard, SkeletonList } from "@groot/ui/loading-skeleton";
import { useConfirm } from "@groot/ui/primitives";
import { Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { type AppSetting, useAppSettingsData } from "@groot/shell/hooks/useAppSettingsData";
import { useSettingDraft } from "@groot/shell/hooks/useSettingDraft";
import { useAction } from "@groot/shell/lib/feedback";
import { QueryView } from "@groot/shell/lib/query-view";
import { SettingEditorPane } from "./AppSettingsEditorPane.internal";
import { SettingsKeyList } from "./AppSettingsKeyList.internal";

const settingKeySchema = z.object({
  key: z.string().trim().min(1, "Key is required"),
});

/**
 * Placeholder mirroring the toolbar and master/detail grid while settings
 * load, composed from the shared skeleton primitives.
 */
function AppSettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-5 w-64" />
        <div className="flex gap-2">
          <Skeleton className="h-7 w-24 rounded-xl" />
          <Skeleton className="h-7 w-28 rounded-xl" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card className="gap-0 p-0">
          <div className="border-b border-border p-3">
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <SkeletonList rows={3} leading="none" trailing={false} />
        </Card>
        <SkeletonCard titleWidth="w-40" description>
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-[400px] w-full" />
            </div>
          </div>
        </SkeletonCard>
      </div>
    </div>
  );
}

export function AppSettings() {
  const data = useAppSettingsData();
  const editor = (settings: AppSetting[]) => <SettingsEditor data={data} settings={settings} />;
  return (
    <QueryView
      query={data.settings}
      loading={<AppSettingsSkeleton />}
      subject="settings"
      empty={editor([])}
    >
      {editor}
    </QueryView>
  );
}

function SettingsEditor({
  data,
  settings,
}: {
  data: ReturnType<typeof useAppSettingsData>;
  settings: AppSetting[];
}) {
  const confirm = useConfirm();

  // Editor state: which setting is open, and the new-setting form.
  const [userSelectedKey, setUserSelectedKey] = useState<string | null>(null);
  const [showNewSettingForm, setShowNewSettingForm] = useState(false);

  // Selection: the user's explicit choice, else the first setting once loaded.
  const selectedKey = userSelectedKey ?? settings[0]?.key ?? null;
  const selected = settings.find((setting) => setting.key === selectedKey) ?? null;
  const draft = useSettingDraft(selected);

  const save = useAction(
    (key: string) => data.save(key, draft.parse(), draft.description || undefined),
    {
      // Saving changes nothing on screen, so this one says it happened.
      success: (saved) => `Saved “${saved.key}”`,
      errorTitle: "Save failed",
      fallback: "Unable to update setting",
    },
  );

  const remove = useAction((key: string) => data.remove(key), {
    confirm: (key) => ({
      title: `Delete “${key}”?`,
      description: "The setting and its value are removed for every user. This cannot be undone.",
      confirmLabel: "Delete",
      destructive: true,
    }),
    errorTitle: "Delete failed",
    fallback: "Unable to delete setting",
    onSuccess: () => setUserSelectedKey(null),
  });

  const create = useAction((key: string) => data.create(key, {}, "New setting"), {
    errorTitle: "Create failed",
    fallback: "Unable to create setting",
    onSuccess: (created) => {
      setUserSelectedKey(created.key);
      setShowNewSettingForm(false);
    },
  });

  /** Leaving a dirty draft (another setting, a new one) asks first. */
  const leaveDraft = async (): Promise<boolean> =>
    !draft.isDirty ||
    confirm({
      title: "Discard unsaved changes?",
      description: `Your edits to “${selectedKey}” have not been saved.`,
      confirmLabel: "Discard",
      destructive: true,
    });

  const selectKey = async (key: string) => {
    if (key === selectedKey) return;
    if (await leaveDraft()) setUserSelectedKey(key);
  };

  const createSetting = async (key: string) => {
    if (await leaveDraft()) await create.run(key);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex justify-end">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void data.refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setShowNewSettingForm(true)}>
            <Plus className="size-3.5" />
            Add setting
          </Button>
        </div>
      </div>

      {/* Add-setting inline form */}
      {showNewSettingForm && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-sm">New setting</CardTitle>
            <CardDescription className="text-xs">
              Name its key. You edit the value next.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form
              schema={settingKeySchema}
              defaultValues={{ key: "" }}
              onSubmit={({ key }) => createSetting(key)}
              className="flex items-start gap-2"
            >
              <FormField name="key" className="flex-1">
                <Input placeholder="e.g. featureFlags, theme, rateLimits" />
              </FormField>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Creating…" : "Create"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowNewSettingForm(false)}>
                Cancel
              </Button>
            </Form>
          </CardContent>
        </Card>
      )}

      {/* Master / detail */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <SettingsKeyList
          settings={settings}
          selectedKey={selectedKey}
          onSelect={(key) => void selectKey(key)}
        />
        <SettingEditorPane
          selectedKey={selectedKey}
          draft={draft}
          onRemove={(key) => void remove.run(key)}
          removing={remove.isPending}
          onSave={(key) => void save.run(key)}
          saving={save.isPending}
        />
      </div>
    </div>
  );
}
