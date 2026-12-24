import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, buildUrl } from "@groot/shell/lib/api";
import { toastError } from "@groot/shell/lib/feedback";
import { usePageQuery } from "@groot/shell/lib/query-view";
// Leaf module, not the `@groot/core/storage` barrel: the barrel's graph
// reaches the server middlewares (`node:async_hooks`), which the client
// tsconfig has no types for. It is zod-only, so its one function is safe here.
import { isActiveContentType } from "@groot/core/storage/storage.schema";
import type { FileInfo, UploadFilesResult } from "@groot/core/storage/storage.schema";

/** Aliases of the core wire types in `@groot/core/storage` (type-only
 *  imports, erased at build) — kept under the names clients already import. */
export type StorageFile = FileInfo;
export type UploadResult = UploadFilesResult;

/** Query keys; every storage write invalidates `storageKeys.root`. */
export const storageKeys = {
  root: ["storage"] as const,
  files: (folder: string) => [...storageKeys.root, "files", folder] as const,
};

/**
 * The storage HTTP calls, without React. Each resolves with the server's data
 * or rejects with the `apiClient` error; none toasts.
 */
export const storageApi = {
  /** One folder level; `folder` is `""` for the root or a path ending with `/`. */
  list: (folder: string) =>
    apiClient.get<StorageFile[]>("/storage/files", { folder: folder || undefined }),
  /** Upload one or many files into `folder` in a single request. */
  upload: (files: File[], folder: string) => {
    const formData = new FormData();
    for (const file of files) formData.append("file", file);
    formData.append("folder", folder);
    return apiClient.postForm<UploadResult>("/storage/files/upload", formData);
  },
  deleteFiles: (filePaths: string[]) => apiClient.delete<void>("/storage/files", { filePaths }),
  createFolder: (folderPath: string) =>
    apiClient.post<{ folderPath: string }>("/storage/folders", { folderPath }),
  deleteFolder: (folderPath: string) =>
    apiClient.delete<{ deletedCount: number }>(
      `/storage/folders/${encodeURIComponent(folderPath)}`,
    ),
  rename: (oldPath: string, newPath: string) =>
    apiClient.put<{ newPath: string }>("/storage/files/rename", { oldPath, newPath }),
  /** The file's bytes, typed by the response's content type. */
  blob: (filePath: string) => apiClient.getBlob("/storage/files/download", { filePath }),
  /** The folder as a ZIP; `""` is the whole bucket. */
  folderZip: (folderPath: string) =>
    apiClient.getBlob("/storage/folders/download", { folderPath: folderPath || undefined }),
  /** Where the folder's ZIP is served; `""` is the whole bucket. */
  folderZipUrl: (folderPath: string) =>
    buildUrl("/storage/folders/download", { folderPath: folderPath || undefined }),
};

/** Save `blob` to the person's downloads as `name`, through a temporary blob URL. */
function saveBlob(blob: Blob, name: string): void {
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = name;
  link.click();
  // Revoked later, not at once: some browsers read the URL after `click()` returns.
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60_000);
}

/**
 * Save a folder as a ZIP named after it (`docs/` → `docs.zip`, the root →
 * `storage.zip`). Rejects with the `ApiError` when the server refuses (a 404,
 * a 429 from the rate limiter, a 500) or the archive breaks off mid-way.
 *
 * The page reads the archive itself and saves it from memory, as
 * `downloadFile` does. A link to the URL, left for the browser to download,
 * saved an error response as "download.json" with no message, and in some
 * browsers did nothing at all.
 */
export async function downloadFolder(folderPath: string): Promise<void> {
  const name = folderPath.replace(/\/$/, "").split("/").pop() || "storage";
  saveBlob(await storageApi.folderZip(folderPath), `${name}.zip`);
}

/** Save a file to the person's downloads through a temporary blob URL. Rejects on failure. */
export async function downloadFile(filePath: string, name: string): Promise<void> {
  saveBlob(await storageApi.blob(filePath), name);
}

/**
 * A blob keeps only the MIME essence (`text/plain`), not the response's
 * charset, so a blob URL of UTF-8 text opens as windows-1252 mojibake
 * ("✓" as "âœ“"). Re-type text blobs as UTF-8 before viewing them.
 */
function withTextCharset(blob: Blob): Blob {
  if (!blob.type.startsWith("text/") || /charset=/i.test(blob.type)) return blob;
  return new Blob([blob], { type: `${blob.type};charset=utf-8` });
}

/**
 * A blob URL is a document of this app's origin, so a blob typed as HTML or
 * SVG would run the file's script with the viewer's session. That is why the
 * download route sends such files as attachments; a blob URL drops that
 * header. Show their source instead: same bytes, a type no browser executes.
 */
function asViewable(blob: Blob): Blob {
  if (!isActiveContentType(blob.type)) return withTextCharset(blob);
  return new Blob([blob], { type: "text/plain;charset=utf-8" });
}

/**
 * Open a file in a new tab. Opens the tab before the first await so the
 * browser ties it to the click's user activation (opening after an await is
 * popup-blocked); a blocked popup falls back to the same tab. A file that
 * could run script (HTML, SVG, XML, JS) opens as plain text. Rejects on
 * failure, after closing the empty tab.
 */
export async function viewFile(filePath: string): Promise<void> {
  const win = window.open("", "_blank");
  try {
    const blobUrl = window.URL.createObjectURL(asViewable(await storageApi.blob(filePath)));
    if (win) win.location.href = blobUrl;
    else window.location.href = blobUrl;
    // The tab has loaded the blob by the time this fires; release it so the
    // blob data isn't pinned for the page's lifetime.
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
  } catch (error) {
    win?.close();
    throw error;
  }
}

/** One folder level (see `storageApi.list`), to show with `QueryView`. */
export function useStorageFiles(folder: string) {
  return usePageQuery({
    queryKey: storageKeys.files(folder),
    queryFn: () => storageApi.list(folder),
  });
}

/** What an upload of `count` files says when the server stored none of them. */
export function nothingUploaded(count: number): string {
  return count === 1 ? "Unable to upload file" : `None of the ${count} files uploaded`;
}

/** Most failed files a toast names; an upload can hold 50. */
const MAX_NAMED_FILES = 3;

/**
 * Report the files an upload could not store. The server answers 200 even when
 * some of them, or all of them, failed.
 */
export function toastFailedUploads({ uploadedFiles, failedFiles }: UploadResult): void {
  const count = failedFiles.length;
  if (count === 0) return;
  if (uploadedFiles.length === 0) {
    toast.error("Upload failed", { description: nothingUploaded(count) });
    return;
  }
  const names = failedFiles
    .slice(0, MAX_NAMED_FILES)
    .map(({ filePath }) => filePath.slice(filePath.lastIndexOf("/") + 1))
    .join(", ");
  const more = count > MAX_NAMED_FILES ? ` and ${count - MAX_NAMED_FILES} more` : "";
  toast.error(`${count} file${count === 1 ? "" : "s"} failed`, { description: names + more });
}

/** One storage write as a mutation: refetches the listings, toasts a failure. */
function useStorageMutation<TData, TVars>(
  write: (vars: TVars) => Promise<TData>,
  failure: { title: string; fallback: string },
  onSuccess?: (data: TData) => void,
) {
  const queryClient = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: write,
    // The default pauses a mutation while the browser is offline: nothing on
    // screen, then a late write on reconnect. Run it, so it fails and says so.
    networkMode: "always",
    onSuccess: async (data) => {
      const refetched = queryClient.invalidateQueries({ queryKey: storageKeys.root });
      onSuccess?.(data);
      await refetched;
    },
    onError: (error) => toastError(error, failure),
  });
}

/**
 * Upload one or many files into `folder` in a single request.
 *
 * @deprecated Use `useStorageBrowser()`, or `useAction` with `storageApi.upload`.
 */
export function useUploadFiles() {
  return useStorageMutation(
    (params: { files: File[]; folder: string }) => storageApi.upload(params.files, params.folder),
    { title: "Upload failed", fallback: "Unable to upload files" },
    toastFailedUploads,
  );
}

/** @deprecated Use `useStorageBrowser()`, or `useAction` with `storageApi.deleteFiles`. */
export function useDeleteFiles() {
  return useStorageMutation(storageApi.deleteFiles, {
    title: "Delete failed",
    fallback: "Unable to delete files",
  });
}

/** @deprecated Use `useStorageBrowser()`, or `useAction` with `storageApi.createFolder`. */
export function useCreateFolder() {
  return useStorageMutation(storageApi.createFolder, {
    title: "Failed to create folder",
    fallback: "Please try again",
  });
}

/** @deprecated Use `useStorageBrowser()`, or `useAction` with `storageApi.deleteFolder`. */
export function useDeleteFolder() {
  return useStorageMutation(storageApi.deleteFolder, {
    title: "Delete failed",
    fallback: "Unable to delete folder",
  });
}

/** @deprecated Use `useStorageBrowser()`, or `useAction` with `storageApi.rename`. */
export function useRenameFile() {
  return useStorageMutation(
    (params: { oldPath: string; newPath: string }) =>
      storageApi.rename(params.oldPath, params.newPath),
    { title: "Rename failed", fallback: "Unable to rename file" },
  );
}
