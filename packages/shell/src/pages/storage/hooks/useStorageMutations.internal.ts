import { useAction } from "@groot/shell/lib/feedback";
import {
  downloadFile,
  downloadFolder,
  nothingUploaded,
  storageApi,
  storageKeys,
  toastFailedUploads,
  viewFile,
  type StorageFile,
} from "./useStorage";

const INVALIDATE = [storageKeys.root];

/** The folder a key lives in: `""` or a path ending with `/`. */
function folderOf(key: string): string {
  return key.slice(0, key.lastIndexOf("/") + 1);
}

/**
 * Every change the browser can make to the open folder, and the reads that can
 * fail. Each runs through `useAction`, so it owns its confirmation, failure
 * toast and invalidation.
 */
export function useStorageMutations({
  path,
  forget,
  closeDialog,
}: {
  /** The open folder: `""` for the root, else a path ending with `/`. */
  path: string;
  /** Drops keys that left the listing from the selection. */
  forget: (keys: string[]) => void;
  closeDialog: () => void;
}) {
  const upload = useAction(
    async (list: File[]) => {
      const result = await storageApi.upload(list, path);
      if (result.uploadedFiles.length === 0) throw new Error(nothingUploaded(list.length));
      return result;
    },
    {
      errorTitle: "Upload failed",
      fallback: (list) => (list.length === 1 ? "Unable to upload file" : "Unable to upload files"),
      invalidate: INVALIDATE,
      onSuccess: toastFailedUploads,
    },
  );

  const createFolder = useAction(
    (name: string) => {
      const trimmed = name.trim().replace(/\/+$/u, "");
      if (!trimmed) return Promise.reject(new Error("Enter a folder name"));
      return storageApi.createFolder(`${path}${trimmed}/`);
    },
    {
      errorTitle: "Folder not created",
      fallback: "Unable to create folder",
      invalidate: INVALIDATE,
      onSuccess: () => closeDialog(),
    },
  );

  const rename = useAction(
    ({ file, newName }: { file: StorageFile; newName: string }) => {
      const name = newName.trim();
      if (!name) return Promise.reject(new Error("Enter a file name"));
      return storageApi.rename(file.key, `${folderOf(file.key)}${name}`);
    },
    {
      errorTitle: "Rename failed",
      fallback: "Unable to rename file",
      invalidate: INVALIDATE,
      onSuccess: (_data, { file }) => {
        forget([file.key]);
        closeDialog();
      },
    },
  );

  // One action for every file delete, so a single and a bulk delete never overlap.
  const removeFiles = useAction((targets: string[]) => storageApi.deleteFiles(targets), {
    confirm: (targets) => ({
      title:
        targets.length === 1
          ? `Delete "${targets[0].slice(folderOf(targets[0]).length)}"?`
          : `Delete ${targets.length} files?`,
      description:
        targets.length === 1
          ? "The file will be permanently removed."
          : "Selected files will be permanently removed.",
      confirmLabel: "Delete",
      destructive: true,
    }),
    errorTitle: "Delete failed",
    fallback: (targets) =>
      targets.length === 1 ? "Unable to delete file" : "Unable to delete files",
    invalidate: INVALIDATE,
    onSuccess: (_data, targets) => forget(targets),
  });

  const removeFolder = useAction((folderKey: string) => storageApi.deleteFolder(folderKey), {
    confirm: (folderKey) => ({
      title: `Delete folder "${folderKey}"?`,
      description: "The folder and everything inside it will be permanently deleted.",
      confirmLabel: "Delete",
      destructive: true,
    }),
    errorTitle: "Delete failed",
    fallback: "Unable to delete folder",
    invalidate: INVALIDATE,
  });

  const view = useAction((file: StorageFile) => viewFile(file.key), {
    errorTitle: "View failed",
    fallback: "Unable to view file",
  });

  const download = useAction((file: StorageFile) => downloadFile(file.key, file.name), {
    errorTitle: "Download failed",
    fallback: "Unable to download file",
  });

  const downloadZip = useAction((folderKey: string) => downloadFolder(folderKey), {
    errorTitle: "Download failed",
    fallback: "Unable to download folder",
  });

  return { upload, createFolder, rename, removeFiles, removeFolder, view, download, downloadZip };
}
