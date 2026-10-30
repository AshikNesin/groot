---
"@groot/core": major
"@groot/shell": major
---

The storage HTTP interface is narrowed to what the Storage page uses, and paths are validated once, at the edge.

- **Breaking:** `POST /api/v1/storage/files/upload` takes one or many files (field `file`, repeated, up to 50) plus an optional `folder`, stores each at `<folder><file name>`, and returns `{ uploadedFiles, failedFiles }`. The `filePath` and `contentType` form fields are gone (the content type comes from the file). Migration: send `folder` instead of a full `filePath`; to store under another name, call `storageService.uploadFile()` from server code.
- **Breaking:** `POST /files/bulk-upload` is removed (it ignored the folder); use `POST /files/upload`. `storageService.bulkUpload()` is renamed `uploadFiles()`.
- **Breaking:** `GET /files/metadata` and `storageService.getFileMetadata()` are removed; use `storage.head(key)`.
- **Breaking:** `GET /files` takes `folder` instead of `prefix` and `delimiter`, and always lists one folder level; the empty-delimiter mode is removed. `storageService.listFiles()` takes `{ folder }`.
- **Breaking:** file paths with a leading, trailing or doubled `/`, or a `.` / `..` segment, are rejected with `400`, as are upload file names containing `/`. Folder paths are normalised to `a/b/` (a trailing `/` is no longer required on `POST /folders` and `DELETE /folders/:folderPath`), and the schemas are now the only place that checks them: `createFolder()` and `deleteFolder()` no longer reject a path without a trailing `/`, so pass one when calling them directly. The schema module exports `filePathSchema`, `folderPathSchema`, `uploadFilesSchema`, `deleteFolderSchema` and `MAX_UPLOAD_FILES`; `getFileMetadataSchema` is removed.
- New `parseForm(c, schema)` in `@groot/core/utils/controller.utils` validates a multipart or urlencoded body like `parseBody` does JSON.
- **Breaking (`@groot/shell`):** `useUploadFile()` is replaced by `useUploadFiles()`, which takes `{ files, folder }` and uploads in one request; `useStorageFiles(folder)` sends `folder`. Multi-file uploads on the Storage page now land in the open folder through the single upload route.
