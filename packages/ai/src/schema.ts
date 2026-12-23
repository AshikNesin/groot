import {
  arr,
  bool,
  int,
  lit,
  nul,
  num,
  obj,
  oneOf,
  opt,
  str,
  union,
  unknown,
} from "@earendil-works/pi-schema";
import { Optional } from "@earendil-works/pi-schema";
import type { Schema } from "@earendil-works/pi-schema";
import { z } from "zod";

/**
 * Convert a Zod schema to a pi-schema (JSON Schema) for pi-ai tool
 * definitions. Supports common types: string, number, boolean, object, array,
 * optional, enum, nullable.
 *
 * Reads Zod's internal `_def`. Zod 4 renamed the discriminator from
 * `_def.typeName` (PascalCase, e.g. "ZodString") to `_def.type` (lowercase,
 * e.g. "string"), and changed enum (`values`→`entries`) and literal storage.
 * Both shapes are handled so this works under zod 3 and zod 4.
 */
export function zodToSchema(schema: z.ZodTypeAny): Schema | Optional {
  // Access internal Zod definition - ZodTypeAny doesn't expose _def in types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const def = (schema as any)._def;
  if (!def) {
    return unknown();
  }

  // v4: type (a string); v3: typeName. v3 ZodArray also has `type`, but it is the element schema.
  const typeName: string = typeof def.type === "string" ? def.type : def.typeName;

  // v3 stores .describe() in _def.description; v4 registers it as meta,
  // exposed via the schema's `description` getter.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const description: string | undefined = def.description ?? (schema as any).description;
  const opts = description ? { description } : undefined;

  switch (typeName) {
    case "ZodString":
    case "string":
      return str(opts);

    case "ZodNumber":
    case "number":
      // Zod 4 models .int() as a { check: "number_format", format: "safeint" }
      // entry in _def.checks; Zod 3 used { kind: "int" }.
      return def.checks?.some(
        (c: { kind?: string; format?: string }) =>
          c.kind === "int" || c.format === "safeint" || c.format === "int",
      )
        ? int(opts)
        : num(opts);

    case "ZodBoolean":
    case "boolean":
      return bool(opts);

    case "ZodObject":
    case "object": {
      const shape = typeof def.shape === "function" ? def.shape() : def.shape;
      if (!shape) return obj({}, opts);
      const properties: { [name: string]: Schema | Optional } = {};
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodToSchema(value as z.ZodTypeAny);
      }
      return obj(properties, opts);
    }

    case "ZodArray":
    case "array":
      return arr(required(zodToSchema(def.element ?? def.type)), opts);

    case "ZodOptional":
    case "optional":
      return opt(withDescription(required(zodToSchema(def.innerType)), description));

    case "ZodNullable":
    case "nullable":
      return union([required(zodToSchema(def.innerType)), nul()], opts);

    case "ZodEnum":
    case "enum": {
      // v4: entries (object); v3: values (array)
      const values: string[] = def.entries ? Object.keys(def.entries) : (def.values as string[]);
      return oneOf(values, opts);
    }

    case "ZodLiteral":
    case "literal": {
      // v3: value; v4: values (array or object)
      const v =
        def.value ?? (Array.isArray(def.values) ? def.values[0] : Object.keys(def.values)[0]);
      return lit(v, opts);
    }

    case "ZodDefault":
    case "default":
      // The model may omit a defaulted field; Zod fills in the default.
      return opt(withDescription(required(zodToSchema(def.innerType)), description));

    case "ZodEffects":
    case "pipe": // v4 models transforms as a "pipe" with .in/.out
      return required(zodToSchema(def.schema ?? def.in));

    default:
      return fromZodJsonSchema(schema);
  }
}

/** Zod's own conversion, for the types this one has no builder for (unions, records, dates). */
function fromZodJsonSchema(schema: z.ZodTypeAny): Schema {
  try {
    const { $schema: _, ...json } = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
    return json as Schema;
  } catch {
    return unknown();
  }
}

/** Carry a wrapper's `.describe()` onto the schema it wraps (inner descriptions win). */
function withDescription(schema: Schema, description: string | undefined): Schema {
  return description && !(schema as { description?: string }).description
    ? ({ ...schema, description } as Schema)
    : schema;
}

/**
 * Strip the property-optionality marker: `opt()` is only meaningful inside
 * `obj()` properties, so a schema appearing in any other position keeps its
 * inner shape (a required inner is exactly what TypeBox's Type.Optional
 * unwrapped to in the same position).
 */
function required(schema: Schema | Optional): Schema {
  return schema instanceof Optional ? schema.schema : schema;
}
