import { Hono } from "hono";
import { contractRoutes } from "../contract-routes";
import { routeBodyLimit } from "../middlewares/body-limit.middleware";
import { storageRateLimiter, uploadRateLimiter } from "../middlewares/rate-limit.middleware";
import { parseParams } from "../utils/controller.utils";
import * as storageService from "./storage.service";
import { deleteFolderSchema, isActiveContentType, storageContract } from "./storage.schema";
import { sanitizeFileName } from "./storage.utils";
import type { AppEnv } from "../types";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

/**
 * Text without a declared charset is decoded by browsers as windows-1252, so a
 * UTF-8 file viewed inline shows mojibake ("✓" as "âœ“"). Uploads are UTF-8 in
 * practice: say so when the stored type names no charset.
 */
function withTextCharset(contentType: string): string {
  if (!/^text\//i.test(contentType) || /;\s*charset=/i.test(contentType)) return contentType;
  return `${contentType}; charset=utf-8`;
}

const router = new Hono<AppEnv>();
router.use(storageRateLimiter);
router.route(
  "/",
  contractRoutes(storageContract, {
    list: async ({ query }) => storageService.listFiles({ folder: query.folder }),

    upload: [
      uploadRateLimiter,
      // Replaces the app's 1 MB API limit, wherever this router is mounted.
      routeBodyLimit(MAX_UPLOAD_BYTES),
      async ({ form }) =>
        storageService.uploadFiles({
          files: form.file.map((file) => ({
            filePath: `${form.folder}${file.name}`,
            fileData: file,
            contentType: file.type,
          })),
        }),
    ],

    download: async ({ c, query }) => {
      const file = await storageService.downloadFile({ filePath: query.filePath });
      const active = isActiveContentType(file.contentType);
      return c.body(file.bytes, 200, {
        "Content-Type": withTextCharset(file.contentType),
        "Content-Disposition": `${active ? "attachment" : "inline"}; ${sanitizeFileName(file.fileName)}`,
        "X-Content-Type-Options": "nosniff",
      });
    },

    deleteFiles: async ({ body }) => storageService.deleteFiles({ filePaths: body.filePaths }),

    rename: async ({ body }) =>
      storageService.renameFile({ oldPath: body.oldPath, newPath: body.newPath }),

    createFolder: async ({ body }) => storageService.createFolder({ folderPath: body.folderPath }),

    /**
     * The folder as a ZIP, streamed: files are read one chunk at a time as the
     * client takes them. `Content-Length` is exact, so the browser shows progress.
     */
    downloadFolder: async ({ c, query }) => {
      const zip = await storageService.downloadFolder({ folderPath: query.folderPath });
      return c.body(zip.stream, 200, {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.size),
        "Content-Disposition": `attachment; ${sanitizeFileName(zip.fileName)}`,
        "X-Content-Type-Options": "nosniff",
        // Sizes are fixed up front: a transform (gzip) on the way would break them.
        "Cache-Control": "no-store, no-transform",
      });
    },

    deleteFolder: async ({ c }) => {
      const params = parseParams(c, deleteFolderSchema);
      return storageService.deleteFolder({ folderPath: params.folderPath });
    },
  }),
);

export default router;
