import { Download, Edit3, Eye, Trash2 } from "lucide-react";
import type { FileAction, StorageBrowserActions } from "./useStorageBrowser";
import type { StorageFile } from "./useStorage";

/** The actions a row offers for a file or a folder, in the order both row layouts show them. */
export function storageFileActions(
  file: StorageFile,
  actions: StorageBrowserActions,
): FileAction[] {
  return file.isDirectory
    ? [
        {
          id: "download",
          label: "Download",
          ariaLabel: `Download folder ${file.name} as ZIP`,
          icon: Download,
          run: () => actions.downloadFolder(file.key),
        },
        {
          id: "delete",
          label: "Delete folder",
          ariaLabel: `Delete folder ${file.name}`,
          icon: Trash2,
          destructive: true,
          run: () => void actions.removeFolder(file),
        },
      ]
    : [
        {
          id: "view",
          label: "View",
          ariaLabel: `View ${file.name}`,
          icon: Eye,
          run: () => void actions.view(file),
        },
        {
          id: "download",
          label: "Download",
          ariaLabel: `Download ${file.name}`,
          icon: Download,
          run: () => void actions.download(file),
        },
        {
          id: "rename",
          label: "Rename",
          ariaLabel: `Rename ${file.name}`,
          icon: Edit3,
          run: () => actions.openDialog({ kind: "rename", file }),
        },
        {
          id: "delete",
          label: "Delete",
          ariaLabel: `Delete ${file.name}`,
          icon: Trash2,
          destructive: true,
          run: () => void actions.removeFile(file),
        },
      ];
}
