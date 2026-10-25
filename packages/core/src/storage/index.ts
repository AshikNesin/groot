export { default as storageRoutes } from "./storage.routes";
export * as storageService from "./storage.service";
export * as storageValidation from "./storage.schema";
export { files, getFiles, setStorageAdapter } from "./files";
export { r2Storage } from "./r2.adapter";

export { Files, FilesError } from "files-sdk";
export type {
  Adapter,
  AdapterCapabilities,
  Body,
  ByteRange,
  DownloadOptions,
  FileHandle,
  ListOptions,
  ListResult,
  OperationOptions,
  SignedUpload,
  SignUploadOptions,
  StoredFile,
  UploadOptions,
  UploadResult,
  UrlOptions,
} from "files-sdk";
