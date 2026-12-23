import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { zodToSchema } from "@groot/ai";
import type { Schema } from "@earendil-works/pi-schema";

describe("zodToSchema", () => {
  it("converts primitives", () => {
    expect(zodToSchema(z.string())).toEqual({ type: "string" });
    expect(zodToSchema(z.number())).toEqual({ type: "number" });
    expect(zodToSchema(z.number().int())).toEqual({ type: "integer" });
    expect(zodToSchema(z.boolean())).toEqual({ type: "boolean" });
  });

  it("carries descriptions", () => {
    expect(zodToSchema(z.string().describe("a name"))).toEqual({
      type: "string",
      description: "a name",
    });
  });

  it("converts objects, arrays, enums, nullable and defaults (zod 4)", () => {
    const out = zodToSchema(
      z.object({
        name: z.string(),
        tags: z.array(z.string()).optional(),
        kind: z.enum(["a", "b"]),
        note: z.string().nullable(),
        count: z.number().default(3),
      }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any;

    expect(out.type).toBe("object");
    expect(out.properties.name).toEqual({ type: "string" });
    expect(out.properties.tags).toMatchObject({ type: "array", items: { type: "string" } });
    expect(out.properties.kind).toMatchObject({ enum: ["a", "b"] });
    expect(out.properties.note).toMatchObject({ anyOf: [{ type: "string" }, { type: "null" }] });
    expect(out.properties.count).toMatchObject({ type: "number" });
    // a defaulted field may be omitted by the model; Zod applies the default
    expect(out.required).toEqual(["name", "kind", "note"]);
  });

  it("keeps .describe() on objects, arrays, enums, literals and wrappers", () => {
    const d = (s: string) => ({ description: s });
    expect(zodToSchema(z.object({ a: z.string() }).describe("obj"))).toMatchObject(d("obj"));
    expect(zodToSchema(z.array(z.string()).describe("arr"))).toMatchObject(d("arr"));
    expect(zodToSchema(z.enum(["x", "y"]).describe("en"))).toMatchObject(d("en"));
    expect(zodToSchema(z.literal("x").describe("lit"))).toMatchObject(d("lit"));
    expect(zodToSchema(z.string().nullable().describe("nul"))).toMatchObject(d("nul"));
    // pi-schema's opt() is a property marker; the annotation rides on the inner schema
    expect(
      (zodToSchema(z.string().optional().describe("opt")) as { schema: Schema }).schema,
    ).toMatchObject(d("opt"));
    expect(
      (zodToSchema(z.number().default(1).describe("def")) as { schema: Schema }).schema,
    ).toMatchObject(d("def"));
  });

  it("unwraps transforms to their input schema", () => {
    expect(zodToSchema(z.string().transform((s) => s.length))).toEqual({ type: "string" });
  });

  it("describes types it has no builder for with Zod's own JSON Schema", () => {
    const schema = zodToSchema(
      z.object({
        amount: z.union([z.string(), z.number()]),
        tags: z.record(z.string(), z.number()),
      }),
    );
    expect(schema).toMatchObject({
      properties: {
        amount: { type: ["string", "number"] },
        tags: { type: "object", additionalProperties: { type: "number" } },
      },
    });
  });
});
