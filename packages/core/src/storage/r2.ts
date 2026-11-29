import type { R2Bucket, R2ListOptions, R2Object } from "@cloudflare/workers-types";
import {
  bodyContentType,
  bodyToBytes,
  MAX_LIST_LIMIT,
  type ListOptions,
  type ListResult,
  type PutOptions,
  type StorageAdapter,
  type StorageBody,
  type StoredObject,
} from "./adapter";

/**
 * Storage on a Cloudflare R2 bucket *binding* (`env.STORAGE`). No credentials
 * and no SDK: the Worker talks to the bucket directly.
 */
export function r2Storage(bucket: R2Bucket): StorageAdapter {
  const toObject = (object: R2Object): StoredObject => ({
    key: object.key,
    size: object.size,
    contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
    lastModified: object.uploaded,
  });

  return {
    name: "r2",

    async put(key: string, body: StorageBody, options?: PutOptions) {
      const bytes = await bodyToBytes(body);
      const object = await bucket.put(key, bytes.buffer, {
        httpMetadata: { contentType: bodyContentType(body, options?.contentType) },
      });
      if (!object) throw new Error(`Upload failed: ${key}`);
      return toObject(object);
    },

    async get(key: string) {
      const object = await bucket.get(key);
      if (!object) return null;
      return { object: toObject(object), bytes: new Uint8Array(await object.arrayBuffer()) };
    },

    async stream(key: string) {
      const object = await bucket.get(key);
      if (!object) return null;
      // The binding's body stream, read chunk by chunk: never `arrayBuffer()`.
      return {
        object: toObject(object),
        body: object.body as unknown as ReadableStream<Uint8Array>,
      };
    },

    async head(key: string) {
      const object = await bucket.head(key);
      return object ? toObject(object) : null;
    },

    async delete(keys: string[]) {
      // R2 accepts up to 1000 keys per call.
      for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
    },

    async list(options: ListOptions = {}): Promise<ListResult> {
      const listOptions: R2ListOptions = {
        prefix: options.prefix,
        delimiter: options.delimiter,
        cursor: options.cursor,
        limit: Math.min(options.limit ?? MAX_LIST_LIMIT, MAX_LIST_LIMIT),
        // Without it, listed objects carry no content type.
        include: ["httpMetadata"],
      };
      const page = await bucket.list(listOptions);
      return {
        objects: page.objects.map(toObject),
        prefixes: page.delimitedPrefixes,
        cursor: page.truncated ? page.cursor : undefined,
      };
    },

    async copy(from: string, to: string) {
      const source = await bucket.get(from);
      if (!source) throw new Error(`Object not found: ${from}`);
      // Hand `put` the body's stream: R2 streams it from object to object.
      // Reading it with `arrayBuffer()` first would hold the whole object in
      // memory, which a large one cannot fit in a Workers isolate.
      await bucket.put(to, source.body, {
        httpMetadata: source.httpMetadata,
        customMetadata: source.customMetadata,
      });
    },
  };
}
