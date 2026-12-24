import { storage } from "./storage";
import { Boom } from "../errors";
import { logger } from "../logger";
import { openStream, type StorageBody } from "./adapter";
import { zipSize, zipStream, ZipLimitError, type ZipEntry } from "./zip";
import type { FileInfo, UploadFilesResult } from "./storage.schema";

// Declared in the schema module (zod-only) so the client can import the wire
// types without dragging the service's server graph along.
export type { FileInfo, UploadFilesResult };

/**
 * One folder level under `folder` (`""` for the root, otherwise ending in
 * `/`): sub-folders first, then files, each sorted by name. Folders are the
 * adapter's common prefixes.
 */
export async function listFiles({ folder }: { folder: string }): Promise<FileInfo[]> {
  const directories: FileInfo[] = [];
  const files: FileInfo[] = [];

  let cursor: string | undefined;
  do {
    const page = await storage.list({ prefix: folder, delimiter: "/", cursor });
    for (const dirKey of page.prefixes) {
      directories.push({
        key: dirKey,
        name: dirKey.slice(folder.length, -1),
        size: 0,
        lastModified: null,
        isDirectory: true,
      });
    }
    for (const object of page.objects) {
      files.push({
        key: object.key,
        name: object.key.slice(folder.length),
        size: object.size,
        lastModified: object.lastModified?.toISOString() ?? null,
        isDirectory: false,
      });
    }
    cursor = page.cursor;
  } while (cursor);

  return [...directories, ...files].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function uploadFile(params: {
  filePath: string;
  fileData: StorageBody;
  contentType?: string;
}): Promise<{ filePath: string }> {
  if (!params.filePath) throw Boom.badRequest("File path is required");
  const object = await storage.put(params.filePath, params.fileData, {
    contentType: params.contentType,
  });
  return { filePath: object.key };
}

/** Upload several files; one failure does not stop the others. */
export async function uploadFiles(params: {
  files: Array<{ filePath: string; fileData: StorageBody; contentType?: string }>;
}): Promise<UploadFilesResult> {
  const results = await Promise.allSettled(params.files.map((file) => uploadFile(file)));
  const uploadedFiles: string[] = [];
  const failedFiles: Array<{ filePath: string; error: string }> = [];
  results.forEach((result, index) => {
    const filePath = params.files[index]!.filePath;
    if (result.status === "fulfilled") uploadedFiles.push(result.value.filePath);
    else {
      // The adapter's own message can name a path on the server's disk.
      logger.error({ err: result.reason, filePath }, "Storing an uploaded file failed");
      failedFiles.push({ filePath, error: "Unable to store the file" });
    }
  });
  return { uploadedFiles, failedFiles };
}

export async function downloadFile(params: { filePath: string }): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
  fileName: string;
}> {
  const found = await storage.get(params.filePath);
  if (!found) throw Boom.notFound(`File not found: ${params.filePath}`);
  return {
    bytes: found.bytes,
    contentType: found.object.contentType,
    fileName: params.filePath.split("/").pop() ?? "file",
  };
}

/** Delete the given files; missing ones are ignored. */
export async function deleteFiles(params: { filePaths: string[] }): Promise<void> {
  await storage.delete(params.filePaths);
}

/** Folder paths end with `/` (`folderPathSchema` normalises them at the edge). */
export async function createFolder({
  folderPath,
}: {
  folderPath: string;
}): Promise<{ folderPath: string }> {
  await storage.put(`${folderPath}.keep`, "", { contentType: "text/plain" });
  return { folderPath };
}

/**
 * Delete every object under the folder prefix (ending with `/`). `deletedCount`
 * is how many were listed and removed.
 */
export async function deleteFolder({
  folderPath,
}: {
  folderPath: string;
}): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  let cursor: string | undefined;
  do {
    const page = await storage.list({ prefix: folderPath, cursor });
    if (page.objects.length) {
      await storage.delete(page.objects.map((o) => o.key));
      deletedCount += page.objects.length;
    }
    cursor = page.cursor;
  } while (cursor);
  return { deletedCount };
}

export async function copyFile(params: {
  oldPath: string;
  newPath: string;
}): Promise<{ newPath: string }> {
  try {
    await storage.copy(params.oldPath, params.newPath);
  } catch (error) {
    if (await storage.head(params.oldPath)) throw error;
    throw Boom.notFound(`Source file not found: ${params.oldPath}`);
  }
  return { newPath: params.newPath };
}

export async function renameFile(params: {
  oldPath: string;
  newPath: string;
}): Promise<{ newPath: string }> {
  // Renaming onto itself: copying succeeds, then deleting the "old" path would
  // remove the only copy. Keep the 404 contract for a missing source.
  if (params.oldPath === params.newPath) {
    if (!(await storage.head(params.oldPath))) {
      throw Boom.notFound(`Source file not found: ${params.oldPath}`);
    }
    return { newPath: params.newPath };
  }
  await copyFile(params);
  await storage.delete([params.oldPath]);
  return { newPath: params.newPath };
}

/** The marker `createFolder()` writes; a folder download turns it into a directory entry. */
const FOLDER_MARKER = ".keep";

/**
 * A folder (ending with `/`, or `""` for the whole bucket) as a streamed ZIP.
 * Entries are named from the folder itself down (`docs/a.txt` for folder
 * `x/docs/`), so unzipping yields one folder; the root's entries are its keys.
 * A `.keep` marker becomes an empty directory entry, so empty folders survive.
 *
 * Only the listing runs up front (one `list` page per 1000 keys). Each file is
 * opened when the archive reaches it and streamed through, so memory holds one
 * chunk, not the folder. `size` is the archive's exact length.
 */
export async function downloadFolder({ folderPath }: { folderPath: string }): Promise<{
  stream: ReadableStream<Uint8Array>;
  size: number;
  fileName: string;
}> {
  const parent = folderPath.slice(0, folderPath.slice(0, -1).lastIndexOf("/") + 1);
  const entries: Array<ZipEntry & { key: string }> = [];
  let cursor: string | undefined;
  do {
    const page = await storage.list({ prefix: folderPath, cursor });
    for (const object of page.objects) {
      const name = object.key.slice(parent.length);
      const isMarker = name === FOLDER_MARKER || name.endsWith(`/${FOLDER_MARKER}`);
      entries.push({
        key: object.key,
        name: isMarker ? name.slice(0, -FOLDER_MARKER.length) : name,
        size: isMarker ? 0 : object.size,
        lastModified: object.lastModified,
      });
    }
    cursor = page.cursor;
  } while (cursor);
  // The root's own marker would be an entry named "".
  const members = entries.filter((entry) => entry.name !== "");
  if (members.length === 0) throw Boom.notFound(`Folder not found: ${folderPath || "/"}`);

  let size: number;
  try {
    size = zipSize(members);
  } catch (error) {
    if (error instanceof ZipLimitError) throw Boom.entityTooLarge(error.message);
    throw error;
  }

  const stream = zipStream(members, async (entry) => {
    const { key } = entry as ZipEntry & { key: string };
    const found = await openStream(storage, key);
    if (!found) throw new Error(`${key} was deleted while it was being zipped`);
    return found.body;
  });
  const name = folderPath.slice(parent.length, -1) || "storage";
  return { stream, size, fileName: `${name}.zip` };
}
