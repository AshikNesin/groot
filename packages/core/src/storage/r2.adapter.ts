import type { R2Bucket, R2Object } from "@cloudflare/workers-types";
import {
  FilesError,
  type Adapter,
  type Body,
  type DeleteManyOptions,
  type DeleteManyResult,
  type ListOptions,
  type ListResult,
  type OperationOptions,
  type StoredFile,
  type UploadOptions,
  type UploadResult,
} from "files-sdk";

/**
 * files-sdk adapter over a Cloudflare R2 bucket *binding* (`env.STORAGE`).
 * No credentials, no S3 SDK: the Worker talks to the bucket directly. Signed
 * URLs are not available through bindings, so `url()` and `signedUploadUrl()`
 * throw; serve downloads through the API instead.
 */
export function r2Storage(bucket: R2Bucket): Adapter<R2Bucket> {
  const notFound = (key: string) => new FilesError("NotFound", `Object not found: ${key}`);

  const toStoredFile = (object: R2Object, body?: () => Promise<ArrayBuffer>): StoredFile => {
    const bytes =
      body ?? (async () => (await bucket.get(object.key))?.arrayBuffer() ?? new ArrayBuffer(0));
    const type = object.httpMetadata?.contentType ?? "application/octet-stream";
    return {
      key: object.key,
      name: object.key.split("/").pop() ?? object.key,
      size: object.size,
      type,
      lastModified: object.uploaded.getTime(),
      etag: object.httpEtag,
      metadata: object.customMetadata,
      arrayBuffer: bytes,
      text: async () => new TextDecoder().decode(await bytes()),
      blob: async () => new Blob([await bytes()], { type }),
      stream: () =>
        new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(new Uint8Array(await bytes()));
            controller.close();
          },
        }),
    };
  };

  const toBytes = async (body: Body): Promise<ArrayBuffer | string> => {
    if (typeof body === "string" || body instanceof ArrayBuffer) return body;
    if (body instanceof Blob) return body.arrayBuffer();
    if (body instanceof ReadableStream) return new Response(body).arrayBuffer();
    // ArrayBufferView (Uint8Array, Buffer, ...): copy into a plain ArrayBuffer.
    return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
  };

  return {
    name: "r2",
    raw: bucket,
    supportsDelimiter: true,
    supportsMetadata: true,
    supportsCacheControl: true,
    signedUrl: { supported: false },

    async upload(key: string, body: Body, opts?: UploadOptions): Promise<UploadResult> {
      const object = await bucket.put(key, await toBytes(body), {
        httpMetadata: {
          contentType: opts?.contentType ?? (body instanceof Blob ? body.type : undefined),
          cacheControl: opts?.cacheControl,
        },
        customMetadata: opts?.metadata,
      });
      if (!object) throw new FilesError("Provider", `Upload failed: ${key}`);
      return {
        key,
        size: object.size,
        contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
        etag: object.httpEtag,
        lastModified: object.uploaded.getTime(),
      };
    },

    async download(key: string): Promise<StoredFile> {
      const object = await bucket.get(key);
      if (!object) throw notFound(key);
      const bytes = await object.arrayBuffer();
      return toStoredFile(object, async () => bytes);
    },

    async head(key: string): Promise<StoredFile> {
      const object = await bucket.head(key);
      if (!object) throw notFound(key);
      return toStoredFile(object);
    },

    async exists(key: string): Promise<boolean> {
      return (await bucket.head(key)) !== null;
    },

    async delete(key: string): Promise<void> {
      await bucket.delete(key);
    },

    async deleteMany(keys: string[], _opts?: DeleteManyOptions): Promise<DeleteManyResult> {
      // R2 accepts up to 1000 keys per call.
      for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
      return { deleted: keys };
    },

    async copy(from: string, to: string): Promise<void> {
      const source = await bucket.get(from);
      if (!source) throw notFound(from);
      await bucket.put(to, await source.arrayBuffer(), {
        httpMetadata: source.httpMetadata,
        customMetadata: source.customMetadata,
      });
    },

    async move(from: string, to: string): Promise<void> {
      await this.copy(from, to);
      await bucket.delete(from);
    },

    async list(opts?: ListOptions): Promise<ListResult> {
      const page = await bucket.list({
        prefix: opts?.prefix,
        delimiter: opts?.delimiter,
        cursor: opts?.cursor,
        limit: opts?.limit,
      });
      return {
        items: page.objects.map((object) => toStoredFile(object)),
        prefixes: page.delimitedPrefixes,
        cursor: page.truncated ? page.cursor : undefined,
      };
    },

    async url(key: string, _opts?: OperationOptions): Promise<string> {
      throw new FilesError(
        "Provider",
        `Signed URLs are not available through R2 bindings (${key})`,
      );
    },

    async signedUploadUrl(key: string): Promise<never> {
      throw new FilesError(
        "Provider",
        `Signed uploads are not available through R2 bindings (${key})`,
      );
    },
  };
}
