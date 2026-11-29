# File storage

A small file browser (list, upload, download, delete, folders, rename) over a
storage adapter. Three adapters ship; the runtime entry injects one through
`bootstrap({ storage })` and the rest of the code uses `storage` from
`@groot/core/storage`.

| Adapter                                  | File                                  | Used by                                                                                                                                    |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `localStorage(root = "./local/uploads")` | `packages/core/src/storage/node.ts`   | `entry.node.ts` — plain files on disk, content type from the extension, empty folders pruned on delete, a key that escapes the root throws |
| `r2Storage(env.STORAGE)`                 | `packages/core/src/storage/r2.ts`     | `entry.worker.ts` — an R2 bucket binding; no credentials, no SDK                                                                           |
| `memoryStorage()`                        | `packages/core/src/storage/memory.ts` | `tests/server/setup.ts`                                                                                                                    |

`localStorage` and `uploadsRoot` are Node-only, so they are imported from
`@groot/core/storage/node`, not the barrel.

Keys are `/`-separated object paths. Folders are common prefixes, as on any
object store; "creating" a folder writes a `<folder>/.keep` marker.

## The contract (`packages/core/src/storage/adapter.ts`)

```ts
interface StorageAdapter {
  readonly name: string;
  put(
    key: string,
    body: Uint8Array | ArrayBuffer | Blob | string,
    options?: { contentType?: string },
  ): Promise<StoredObject>;
  get(key: string): Promise<{ object: StoredObject; bytes: Uint8Array } | null>;
  head(key: string): Promise<StoredObject | null>;
  delete(keys: string[]): Promise<void>;
  list(options?: {
    prefix?: string;
    delimiter?: string;
    cursor?: string;
    limit?: number;
  }): Promise<ListResult>;
  copy(from: string, to: string): Promise<void>;
  stream?(key: string): Promise<{ object: StoredObject; body: ReadableStream<Uint8Array> } | null>;
}
// StoredObject = { key, size, contentType, lastModified: Date | null }
// ListResult   = { objects: StoredObject[]; prefixes: string[]; cursor?: string }
```

The semantics every adapter follows:

- **Keys** are `/`-separated paths with no leading or trailing `/`.
- **`put`** creates or replaces, and resolves with what `head` reports afterwards.
- **`get` / `head`** resolve to `null` for a missing key.
- **`delete`** removes the keys and ignores missing ones. It returns nothing:
  object stores delete blindly, and a count would cost one `head` per key.
- **`list`** walks keys in ascending order. With `delimiter: "/"` it returns one
  folder level (the objects directly under `prefix` plus the sub-prefixes);
  without it, every key under `prefix`. A page holds at most `limit` entries
  (objects plus prefixes, default and maximum 1000); `cursor` is set only when
  more exist, and passing it back reads the next page.
- **`copy`** replaces `to` with the bytes and content type of `from`, and throws
  when `from` is missing.
- **`stream`** (optional) is `get` as a stream of chunks, for bodies too large
  to hold at once. Read through `openStream(adapter, key)` in `adapter.ts`,
  which falls back to `get` when an adapter has no `stream`. All three
  shipped adapters implement it (R2 hands over the binding's body stream).
- **`contentType`** is the type given to `put`, else the Blob's type, else
  `application/octet-stream`. The local adapter has no metadata store and
  derives it from the extension instead.

`tests/server/core/storage-adapters.test.ts` runs one contract suite against
all three adapters (local on a temp directory, R2 on an in-memory bucket fake).

Need S3, GCS or anything else? Implement these six methods (and `stream`, if
the store can stream, so folder downloads never buffer a whole file) (the helpers
`bodyToBytes`, `bodyContentType` and `listKeys` in `adapter.ts` do the boring
parts), add it to the contract suite, and pass it to `bootstrap()` in your
entry file. Nothing else changes.

## Using it from code

```ts
import { storage } from "@groot/core/storage";

await storage.put("reports/2026-10.csv", csvText, { contentType: "text/csv" });
const found = await storage.get("reports/2026-10.csv"); // { object, bytes } or null
const page = await storage.list({ prefix: "reports/", delimiter: "/" });
await storage.delete(["reports/2026-10.csv"]);
```

The higher-level operations the routes use (sorted folder listing, multi-file
upload, rename as copy + delete, recursive folder delete) are in
`storage.service.ts`, exported as `storageService` from `@groot/core/storage`.
The service trusts its input: `createFolder()` and `deleteFolder()` expect a
folder path ending in `/`, and paths are validated only by the route schemas.

## Module structure

```
packages/core/src/storage/
├── index.ts              # the @groot/core/storage barrel (no Node-only adapter)
├── adapter.ts            # StorageAdapter contract + helpers
├── storage.ts            # the `storage` proxy, setStorageAdapter(), getStorage()
├── node.ts · r2.ts · memory.ts
├── storage.routes.ts     # Hono router (rate-limited, 100 MB upload limit)
├── storage.service.ts    # listFiles, uploadFile, uploadFiles, downloadFile, deleteFiles,
│                         # createFolder, deleteFolder, downloadFolder, renameFile, copyFile
├── zip.ts                # streaming ZIP writer (stored entries, Web streams)
├── storage.schema.ts     # Zod schemas (path validation) and the wire types
└── storage.utils.ts      # getContentType(), sanitizeFileName()
```

## HTTP API

All under `/api/v1/storage`, behind the session guard (`requireSession`) of the protected sub-app
in `app.ts`, and rate-limited per IP by `storageRateLimiter`. Uploads also pass
`uploadRateLimiter` (so they count against both) and a 100 MB body limit that
the route declares itself (`routeBodyLimit`), so it holds wherever the router
is mounted. The
limits come from `config.rateLimits.storage` and `.upload`; defaults are in
[Config](../reference/config.md#settings).

**Storage is one shared namespace, not per user.** The session guard checks
that a caller is signed in and nothing more: every route acts on the path it
is given, and never on who is asking. So in an app with more than one account,
each signed-in user can list, download, overwrite and delete every file, in
every folder. That is right for a single-user app, which is what the browser
page is built for. For a multi-user app, scope storage before you ship it:

- Prefix each user's keys with their id (`users/<userId>/…`), adding the
  prefix on the server and refusing a path that escapes it; or
- Record an owner for each file and check it in every route.

The admin model does not help here on its own: `requireAdmin` would keep
non-admins off the whole API, and with it the storage page.

| Method | Path                                 | Notes                                                                                                                                                                                                     |
| ------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/files?folder=docs/`                | One folder level, folders first then files, each by name. Omit `folder` for the root                                                                                                                      |
| POST   | `/files/upload` _(multipart)_        | Field `file`, repeated for up to 50 files; optional `folder`. Each lands at `<folder><file name>`. Returns `{ uploadedFiles, failedFiles }`                                                               |
| GET    | `/files/download?filePath=…`         | Raw bytes with the object's content type, `Content-Disposition: inline`; `404` when missing                                                                                                               |
| DELETE | `/files`                             | Body `{ "filePaths": [...] }` → `204`; missing files are ignored                                                                                                                                          |
| PUT    | `/files/rename`                      | Body `{ oldPath, newPath }` → `{ newPath }`; `404` when `oldPath` is missing. An existing `newPath` is overwritten                                                                                        |
| POST   | `/folders`                           | Body `{ "folderPath": "docs/2026" }` → `{ folderPath: "docs/2026/" }`; writes a `.keep` marker                                                                                                            |
| GET    | `/folders/download?folderPath=docs/` | The folder as a streamed ZIP (`attachment; filename="docs.zip"`), entries named from the folder down; omit `folderPath` for the whole bucket (`storage.zip`). `404` when empty, `413` past the ZIP limits |
| DELETE | `/folders/:folderPath`               | The path may contain `/`. Deletes every object under the prefix → `{ deletedCount }`                                                                                                                      |

Paths are checked once, by the schemas in `storage.schema.ts`: a file path has
no leading, trailing or doubled `/`, no `.` or `..` segment and no `\`, and an
upload's file names are single segments. A folder is normalised to `""` (the
root) or `a/b/`, so `folder=docs`, `folder=/docs/` and `folder=docs/` are the
same. Anything else is a `400`.

Every JSON route returns `200` with the `{ success, data }` envelope, except
`DELETE /files` (`204`). One failed file in an upload does not fail the rest;
it is listed in `failedFiles`. curl examples are in
[API requests](../reference/api-requests.md#storage-jwt).

The response types `FileInfo` (with `lastModified` as an ISO string, or `null`
when unknown, as for every folder) and
`UploadFilesResult` are declared in `storage.schema.ts`. Client code imports
them type-only from `@groot/core/storage/storage.schema`: the barrel's import
graph reaches server middleware that the client tsconfig cannot type.

## Folder downloads

`downloadFolder()` in `storage.service.ts` lists the folder once (one `list`
page per 1000 keys), then hands the entries to `zipStream()` in `packages/core/src/storage/zip.ts`. The
stream is pull-driven: a file is opened with `openStream()` only when the
archive reaches it, and each chunk goes straight to the response with a
running CRC-32, so memory holds one chunk however big the folder is.

- **Stored, not deflated.** Most stored files (images, PDFs, video, archives)
  are compressed already, and deflating costs CPU a Worker has little of.
  Stored entries also make the archive's length known before the first byte,
  so the route sends an exact `Content-Length` and the browser shows progress.
- **`.keep` markers** become empty directory entries, so empty folders survive.
- **Limits**: no ZIP64, so at most 65,535 entries and 4 GiB per archive; past
  either the route answers `413` before streaming anything.
- **A file that changes mid-download** (its length no longer matches the
  listing) errors the stream, so the client sees a failed download rather than
  a corrupt archive.
- **Workers**: the CRC-32 runs in JavaScript and counts as CPU time, about
  2.5 ms per MB. The free plan's 10 ms CPU limit covers only a few MB per
  archive; the paid plan's default 30 s covers about 12 GB (above the 4 GiB
  cap). I/O wait (reading R2, a slow client) is not CPU time.

The page's folder "Download" action (`downloadFolder()` in `useStorage.ts`)
points a link at the URL instead of fetching it into a blob, so the browser
streams the ZIP to disk itself, with the session cookie.

## Runtime notes

- **Node**: files live under `./local/uploads` relative to the working
  directory (git-ignored). In production they default to `/data/uploads`, next
  to the SQLite file (`uploadsRoot(env)` in `@groot/core/storage/node`); set
  `UPLOADS_DIR` to use another folder.
- **Workers**: the `STORAGE` R2 binding in `wrangler.jsonc`. Bucket bindings
  have no signed URLs, so downloads always stream through the API. Free-plan
  quotas are in
  [Deploying on Cloudflare Workers](../guides/deploy-cloudflare.md#free-plan-limits-that-shaped-the-design).
- **Tests**: `memoryStorage()`; nothing touches the disk outside the adapter contract suite.

## Frontend

`packages/shell/src/pages/storage/` renders the `/storage` page (breadcrumbs,
multi-file upload into the open folder, folder dialog, rename, delete). Two
modules sit under it:

- **Data**, `pages/storage/hooks/useStorage.ts`: `storageKeys`, `storageApi`
  (the HTTP calls, no React, no toasts), `downloadFile(filePath, name)` and
  `viewFile(filePath)` (blob URLs; both reject on failure), and the React
  Query hooks `useStorageFiles(folder)`, `useUploadFiles()` (takes
  `{ files, folder }` and sends one request), `useDeleteFiles()`,
  `useCreateFolder()`, `useDeleteFolder()` and `useRenameFile()`. Every write
  invalidates the `["storage"]` queries.
- **Browser**, `pages/storage/hooks/useStorageBrowser.ts`:
  `useStorageBrowser({ onView? })` is everything the page does.

```ts
const { files, isLoading, path, crumbs, selection, dialog, actions, fileActions, pending } =
  useStorageBrowser();
```

| Member        | What it is                                                                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`        | The open folder, from `?path=` (`""` or `a/b/`); `crumbs` are its `{ name, path }` steps                                                                                                                   |
| `selection`   | `{ keys, has, toggle, selectAll, clear, fileCount }`, derived from the listing on screen                                                                                                                   |
| `dialog`      | `{ kind: "createFolder" }`, `{ kind: "rename", file }` or `null`                                                                                                                                           |
| `actions`     | `open`, `refresh`, `openDialog`, `closeDialog`, `upload(files)`, `createFolder(name)`, `rename(file, newName)`, `removeFile`, `removeFolder`, `removeSelection`, `view`, `download`, `downloadFolder(key)` |
| `fileActions` | `(file) => FileAction[]`: View, Download, Rename, Delete for a file; Download (ZIP), Delete for a folder                                                                                                   |
| `pending`     | `{ upload, createFolder, rename, remove }`                                                                                                                                                                 |

Every operation runs through `useAction` (see
[Mutation feedback](./client.md#mutation-feedback)), so it owns its
confirmation, toasts and invalidation. Every delete confirms, a single file
included.

The selection only ever counts files of the folder on screen: picks are
dropped when the folder changes (by a breadcrumb, a folder row, or a link that
resets `?path` while the page stays mounted), and a key that leaves the
listing (deleted, renamed) no longer counts. So "Delete N files?" can never
reach a file you cannot see.

`DesktopFileRow` and `MobileFileCard` are two renderings of the same
`fileActions(file)` list, so both offer the same actions with the same
accessible names (`Download a.txt`, `Delete folder docs`). `Storage` takes an
`onView(file)` prop to show files in-app instead of in a new tab.

`useStorageActions()` and `handleDownload` / `handleView` (in
`hooks/useStorageActions.ts`) are deprecated wrappers over the browser and the
data module. `tests/client/pages/storage.test.tsx` runs the page against an
in-memory fake of the API.

## Troubleshooting

- **429** — rate limits; tune `config.rateLimits.storage` / `.upload`. On
  Workers each isolate counts on its own unless you add the
  `STORAGE_RATE_LIMITER` / `UPLOAD_RATE_LIMITER` bindings to `wrangler.jsonc`,
  which ship commented out; the binding's own limit then applies instead. See
  [Rate limits on Workers](../guides/deploy-cloudflare.md#rate-limits-on-workers).
- **413 on upload** — larger than 100 MB (`MAX_UPLOAD_BYTES` in `storage.routes.ts`).
  A route of your own that takes big bodies declares its limit the same way,
  with `routeBodyLimit()`; otherwise the app's 1 MB API limit applies.
- **"Storage is not configured"** — the entry did not pass `storage` to
  `bootstrap()`; on Workers that means the `STORAGE` binding is missing.
- **Download prints binary** — it streams raw bytes; use `curl -o file`.
