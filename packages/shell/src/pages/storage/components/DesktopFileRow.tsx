import { Button } from "@groot/ui/button";
import { Checkbox } from "@groot/ui/checkbox";
import { TableCell, TableRow } from "@groot/ui/table";
import type { StorageFile } from "@groot/shell/pages/storage/hooks/useStorage";
import type { FileAction } from "@groot/shell/pages/storage/hooks/useStorageBrowser";
import { File as FileIcon, Folder } from "lucide-react";
import { formatBytes, formatDate } from "@groot/shell/lib/utils";

type Props = {
  file: StorageFile;
  selected: boolean;
  onToggle: (key: string) => void;
  /** Open a folder. */
  onNavigate: (key: string) => void;
  /** The row's actions, from `useStorageBrowser().fileActions(file)`. */
  actions: FileAction[];
};

/** Desktop table row for a single file/folder: one cell of buttons for `actions`. */
export function DesktopFileRow({ file, selected, onToggle, onNavigate, actions }: Props) {
  // The name opens the row: a folder navigates, a file is viewed. So "view"
  // needs no button of its own beside the others; the name button carries its
  // accessible name, which keeps the row's actions the same as the mobile card's.
  const view = actions.find((action) => action.id === "view");
  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell>
        {!file.isDirectory && (
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggle(file.key)}
            aria-label={`Select ${file.name}`}
          />
        )}
      </TableCell>
      <TableCell>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-left"
          onClick={() => (file.isDirectory ? onNavigate(file.key) : view?.run())}
          aria-label={file.isDirectory ? undefined : view?.ariaLabel}
        >
          {file.isDirectory ? (
            <Folder className="size-4 text-muted-foreground" />
          ) : (
            <FileIcon className="size-4 text-muted-foreground" />
          )}
          <span className={file.isDirectory ? "font-medium" : undefined}>{file.name}</span>
        </button>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {file.isDirectory ? "-" : formatBytes(file.size)}
      </TableCell>
      {/* "-" when the date is unknown: folders are key prefixes with no mtime,
          and an adapter may omit a file's. */}
      <TableCell>{file.lastModified ? formatDate(file.lastModified) : "-"}</TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-2">
          {actions
            .filter((action) => action !== view)
            .map(({ id, ariaLabel, icon: Icon, destructive, run }) => (
              <Button key={id} variant="ghost" size="sm" onClick={run} aria-label={ariaLabel}>
                <Icon className={destructive ? "size-4 text-destructive" : "size-4"} />
              </Button>
            ))}
        </div>
      </TableCell>
    </TableRow>
  );
}
