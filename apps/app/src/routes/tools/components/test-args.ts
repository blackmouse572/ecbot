import { pathParamNames } from "@repo/agent-blueprint";
import type { SchemaProp, SchemaPropType } from "./json-schema-editor";

/**
 * The args a test run sends: the JSON box, plus each filled path variable
 * (typed as a number when its parameter is a number). Null when the JSON is
 * not an object.
 */
export const buildTestArgs = (
  argsText: string,
  variables: Record<string, string>,
  inputSchema?: unknown,
): Record<string, unknown> | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(argsText.trim() || "{}");
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const props = (
    inputSchema as { properties?: Record<string, { type?: unknown }> }
  )?.properties;
  const args = { ...(parsed as Record<string, unknown>) };
  for (const [name, raw] of Object.entries(variables)) {
    const value = raw.trim();
    if (!value) continue;
    const type = props?.[name]?.type;
    const numeric =
      (type === "integer" || type === "number") && !isNaN(Number(value));
    args[name] = numeric ? Number(value) : value;
  }
  return args;
};

/** The `{name}`s in the URL path that the args leave empty. */
export const missingPathVariables = (
  url: string,
  args: Record<string, unknown>,
): string[] =>
  [...new Set(pathParamNames(url))].filter(
    (name) =>
      args[name] === undefined || args[name] === null || args[name] === "",
  );

/** One box on the test step: a step-2 field or a `{name}` in the URL. */
export type TestField = {
  key: string;
  type: SchemaPropType;
  description: string;
  required: boolean;
};

/** The step-2 fields, then any URL `{name}` they don't cover. A field the
 * URL uses is always required. */
export const testFields = (rows: SchemaProp[], url: string): TestField[] => {
  const inUrl = new Set(pathParamNames(url));
  const fields: TestField[] = rows.flatMap((row) =>
    row.key.trim()
      ? [
          {
            key: row.key,
            type: row.type,
            description: row.description,
            required: !!row.required || inUrl.has(row.key),
          },
        ]
      : [],
  );
  const known = new Set(fields.map((field) => field.key));
  for (const name of inUrl) {
    if (!known.has(name)) {
      fields.push({
        key: name,
        type: "string",
        description: "",
        required: true,
      });
    }
  }
  return fields;
};

/** The args a test run sends from the boxes, typed by each field. */
export const fieldTestArgs = (
  fields: TestField[],
  values: Record<string, string>,
): Record<string, unknown> => {
  const args: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key]?.trim();
    if (value) args[field.key] = typedValue(field.type, value);
  }
  return args;
};

const typedValue = (type: SchemaPropType, value: string): unknown => {
  if ((type === "integer" || type === "number") && !isNaN(Number(value))) {
    return Number(value);
  }
  if (type === "boolean" && (value === "true" || value === "false")) {
    return value === "true";
  }
  if (type === "array") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value;
};
