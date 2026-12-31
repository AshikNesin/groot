import { useMemo, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import type { LucideIcon } from "lucide-react";
import type { PageQuery } from "@groot/shell/lib/query-view";
import { storageFileActions } from "./storageFileActions.internal";
import { useStorageFiles, type StorageFile } from "./useStorage";
import { useStorageMutations } from "./useStorageMutations.internal";
import { useStorageSelection } from "./useStorageSelection.internal";

/** One breadcrumb: a folder name and the path that opens it (ends with `/`). */
export interface StorageCrumb {
  name: string;
  path: string;
}

/** The dialog the browser has open, if any. */
export type StorageDialog = { kind: "createFolder" } | { kind: "rename"; file: StorageFile };

/**
 * One thing a row can do to its file or folder. Both row adapters
 * (`DesktopFileRow`, `MobileFileCard`) render this list, so they offer the
 * same actions in the same order; the destructive one is last.
 */
export interface FileAction {
  id: "view" | "download" | "rename" | "delete";
  /** The visible text, where the row shows text. */
  label: string;
  /** The accessible name; it starts with `label`, so it names the visible text. */
  ariaLabel: string;
  icon: LucideIcon;
  destructive?: boolean;
  run: () => void;
}

/**
 * The file selection. It only ever counts files of the folder on screen: a
 * key from another folder, or one that left the listing (deleted, renamed),
 * is not in `keys`, so a bulk delete can never reach a file you cannot see.
 */
export interface StorageSelection {
  /** Selected file keys, in listing order. */
  keys: string[];
  has: (key: string) => boolean;
  toggle: (key: string) => void;
  selectAll: () => void;
  clear: () => void;
  /** Delete the selected files, after asking. */
  remove: () => Promise<void>;
  /** How many files (not folders) the listing holds. */
  fileCount: number;
}

export interface StorageBrowserActions {
  open: (folder: string) => void;
  refresh: () => void;
  openDialog: (dialog: StorageDialog) => void;
  closeDialog: () => void;
  upload: (files: File[]) => Promise<void>;
  createFolder: (name: string) => Promise<void>;
  rename: (file: StorageFile, newName: string) => Promise<void>;
  removeFile: (file: StorageFile) => Promise<void>;
  removeFolder: (folder: StorageFile) => Promise<void>;
  view: (file: StorageFile) => Promise<void>;
  download: (file: StorageFile) => Promise<void>;
  /** Save a folder (a listing entry, or `""` for the root) as a ZIP. */
  downloadFolder: (folderKey: string) => void;
}

export interface StorageBrowser {
  /** The open folder's listing, folders first; show it with `QueryView`. */
  listing: PageQuery<StorageFile[]>;
  /** The open folder: `""` for the root, else a path ending with `/`. */
  path: string;
  crumbs: StorageCrumb[];
  /** The selection among `files`, the listing on screen. */
  selectionIn: (files: StorageFile[]) => StorageSelection;
  dialog: StorageDialog | null;
  actions: StorageBrowserActions;
  /** The actions a row offers for `file`. */
  fileActions: (file: StorageFile) => FileAction[];
  pending: { upload: boolean; createFolder: boolean; rename: boolean; remove: boolean };
}

export interface StorageBrowserOptions {
  /** View a file in-app instead of opening it in a new tab. */
  onView?: (file: StorageFile) => void;
}

function crumbsOf(path: string): StorageCrumb[] {
  const parts = path.split("/").filter(Boolean);
  return parts.map((name, index) => ({ name, path: `${parts.slice(0, index + 1).join("/")}/` }));
}

/**
 * The storage file browser: the open folder (`?path=`), its listing, the
 * selection, the open dialog, and every operation. Each operation runs
 * through `useAction`, so it owns its confirmation, failure toast and
 * invalidation. A success has no toast: the listing that changes, or the
 * browser's own download, is the message.
 * Needs `GrootUIProvider`, a `QueryClientProvider` and a nuqs adapter.
 */
export function useStorageBrowser({ onView }: StorageBrowserOptions = {}): StorageBrowser {
  const [path, setPath] = useQueryState("path", parseAsString.withDefault(""));
  const listing = useStorageFiles(path);
  const crumbs = useMemo(() => crumbsOf(path), [path]);
  const [dialog, setDialog] = useState<StorageDialog | null>(null);
  const { selectionIn, forget } = useStorageSelection(path);
  const { upload, createFolder, rename, removeFiles, removeFolder, view, download, downloadZip } =
    useStorageMutations({ path, forget, closeDialog: () => setDialog(null) });

  const actions: StorageBrowserActions = {
    open: (folder) => void setPath(folder),
    refresh: () => void listing.refetch(),
    openDialog: setDialog,
    closeDialog: () => setDialog(null),
    upload: async (list) => {
      if (list.length > 0) await upload.run(list);
    },
    createFolder: async (name) => {
      await createFolder.run(name);
    },
    rename: async (file, newName) => {
      await rename.run({ file, newName });
    },
    removeFile: async (file) => {
      await removeFiles.run([file.key]);
    },
    removeFolder: async (folder) => {
      await removeFolder.run(folder.key);
    },
    view: async (file) => {
      if (onView) onView(file);
      else await view.run(file);
    },
    download: async (file) => {
      await download.run(file);
    },
    downloadFolder: (folderKey) => void downloadZip.run(folderKey),
  };

  return {
    listing,
    path,
    crumbs,
    selectionIn: (files) => selectionIn(files, removeFiles.run),
    dialog,
    actions,
    fileActions: (file) => storageFileActions(file, actions),
    pending: {
      upload: upload.isPending,
      createFolder: createFolder.isPending,
      rename: rename.isPending,
      remove: removeFiles.isPending || removeFolder.isPending,
    },
  };
}
