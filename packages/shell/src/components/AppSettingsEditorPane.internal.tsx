import { lazy, Suspense } from "react";
import { FileJson, Save, Trash2, Undo2 } from "lucide-react";
import { Button } from "@groot/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@groot/ui/card";
import { EmptyState } from "@groot/ui/empty-state";
import { Field } from "@groot/ui/form";
import { Input } from "@groot/ui/input";
import type { useSettingDraft } from "@groot/shell/hooks/useSettingDraft";

const CodeMirrorEditor = lazy(() =>
  import("./CodeMirrorEditor").then((m) => ({ default: m.CodeMirrorEditor })),
);

/** The open setting's description and JSON value, with save, discard and delete. */
export function SettingEditorPane({
  selectedKey,
  draft,
  onRemove,
  removing,
  onSave,
  saving,
}: {
  selectedKey: string | null;
  draft: ReturnType<typeof useSettingDraft>;
  onRemove: (key: string) => void;
  removing: boolean;
  onSave: (key: string) => void;
  saving: boolean;
}) {
  return (
    <Card className="gap-0 p-0">
      {selectedKey ? (
        <>
          <CardHeader className="border-b px-5 py-4">
            <CardTitle className="truncate">{selectedKey}</CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onRemove(selectedKey)}
              disabled={removing}
              className="col-start-2 row-span-2 row-start-1 self-start justify-self-end text-destructive hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
          </CardHeader>

          <CardContent className="space-y-5 px-5 py-4">
            <Field label="Description" htmlFor="description">
              <Input
                id="description"
                value={draft.description}
                onChange={(e) => draft.setDescription(e.target.value)}
                placeholder="Brief description of this setting"
              />
            </Field>
            <Field label="JSON value" htmlFor="jsonEditor">
              <div className="overflow-hidden rounded-xl border border-input">
                <Suspense fallback={<div className="h-[400px]" />}>
                  <CodeMirrorEditor
                    value={draft.jsonValue}
                    height="400px"
                    onChange={(value) => draft.setJsonValue(value)}
                    basicSetup={{
                      lineNumbers: true,
                      highlightActiveLineGutter: true,
                      highlightActiveLine: true,
                      foldGutter: true,
                    }}
                  />
                </Suspense>
              </div>
            </Field>
          </CardContent>

          <CardFooter className="mt-auto justify-end gap-2 px-5 py-3">
            {draft.isDirty && (
              <p className="mr-auto text-xs text-muted-foreground" role="status">
                {draft.serverChanged
                  ? "Unsaved changes. The saved value changed since you started editing."
                  : "Unsaved changes"}
              </p>
            )}
            {draft.isDirty && (
              <Button size="sm" variant="ghost" onClick={draft.discard}>
                <Undo2 className="size-3.5" />
                Discard
              </Button>
            )}
            <Button size="sm" onClick={() => onSave(selectedKey)} disabled={saving}>
              <Save className="size-3.5" />
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </CardFooter>
        </>
      ) : (
        <EmptyState
          icon={FileJson}
          title="No setting selected"
          description="Choose a setting from the list to edit its value."
          className="h-96"
        />
      )}
    </Card>
  );
}
