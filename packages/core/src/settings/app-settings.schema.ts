import { z } from "zod";
import { defineContract, empty, json } from "../contract";

export const upsertAppSettingSchema = z.object({
  // Any JSON. `z.json()` would walk it, which drops `__proto__` keys and
  // overflows the stack on deep nesting.
  value: z.custom<z.JSONType>(),
  metadata: z
    .object({
      description: z.string().optional(),
    })
    .optional(),
});

/** What the service stores: server code may pass any value that JSON can carry. */
export type UpsertAppSettingDTO = Omit<z.infer<typeof upsertAppSettingSchema>, "value"> & {
  value: unknown;
};

/** `POST /settings`: create a setting; refused (409) when the key exists. */
export const createAppSettingSchema = upsertAppSettingSchema.extend({
  key: z.string().trim().min(1, "Key is required"),
});

export type CreateAppSettingDTO = UpsertAppSettingDTO & { key: string };

const appSettingMetadataSchema = z.object({
  description: z.string().optional(),
  updatedAt: z.string(),
});

export type AppSettingMetadata = z.infer<typeof appSettingMetadataSchema>;

export const appSettingSchema = z.object({
  key: z.string(),
  // Optional, because a setting that server code saved as `undefined` has no
  // `value` in its JSON, and one such row must not fail the whole list.
  value: z.unknown().optional() as z.ZodType<unknown>,
  metadata: appSettingMetadataSchema.optional(),
});

/** A setting as JSON carries it. `T` is what the caller knows about its value. */
export interface AppSetting<T = unknown> extends Omit<z.infer<typeof appSettingSchema>, "value"> {
  value: T;
}

/** `app-settings.routes.ts` answers it and `useAppSettingsData` in the shell calls it. */
export const appSettingsContract = defineContract("/settings", {
  list: { route: "GET /", returns: json(z.array(appSettingSchema)) },
  create: { route: "POST /", body: createAppSettingSchema, returns: json(appSettingSchema, 201) },
  get: { route: "GET /:key", returns: json(appSettingSchema) },
  upsert: { route: "PUT /:key", body: upsertAppSettingSchema, returns: json(appSettingSchema) },
  remove: { route: "DELETE /:key", returns: empty },
});
